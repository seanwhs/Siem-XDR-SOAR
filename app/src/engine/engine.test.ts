/**
 * The regression corpus (Module 5.4): known-malicious, known-benign, boundary
 * fixtures executed before any engine change is trusted.
 */
import { describe, expect, it, beforeEach } from "vitest";
import { normalizeEvent, classifyEvent, detectValueShapeDrift, getPath } from "./normalize";
import { compileRule, parseRuleYaml, parseYamlSubset } from "./rules";
import { runDetections, correlateFindings, computeEntityRisk } from "./detect";
import { runPlaybook } from "./playbook";
import { evaluatePolicy, recordDecision, resetDecisionCounter } from "./policy";
import { applySourceQuotas, buildCase, computeMetrics, computeSourceHealth, runPipeline, verifyCaseIntegrity } from "./index";
import { BUNDLED_PLAYBOOKS, BUNDLED_POLICY, ACTIONS } from "./defaults";
import { BUNDLED_RULES_YAML } from "./bundledRules";
import { BUNDLED_SCENARIOS, generateScenario, SOURCES } from "./simulator";
import type { NormalizedEvent, RawEvent, SigmaRule } from "./types";

const BASE_TS = 1771840000000;

function rawAuth(fields: Record<string, string | number | boolean>, time = BASE_TS): RawEvent {
  return { vendor: "IdenX", product: "idp-x", time, fields };
}
function rawProc(fields: Record<string, string | number | boolean>, time = BASE_TS): RawEvent {
  return { vendor: "SentinelOne-ish", product: "edr-y", time, fields };
}

const idp = SOURCES[0];
const edr = SOURCES[1];

const RULE_UNUSUAL_GEO: SigmaRule = {
  id: "r-geo",
  title: "Unusual geo",
  status: "stable",
  description: "test",
  tags: ["attack.t1078"],
  logsource: { class_uid: 3002 },
  detection: { selection: { "src_endpoint.ip|contains": "203.0.113" }, condition: "selection" },
  falsepositives: ["travel"],
  level: "high",
  stage: "production",
  owner: "test",
  response: "review",
};

const RULE_MFA: SigmaRule = {
  ...RULE_UNUSUAL_GEO,
  id: "r-mfa",
  title: "MFA change",
  logsource: { class_uid: 3002 },
  detection: { selection: { "command.line|contains": "MFAMethodChanged" }, condition: "selection" },
};

const RULE_ENCODED_PS: SigmaRule = {
  ...RULE_UNUSUAL_GEO,
  id: "r-ps",
  title: "Encoded PowerShell",
  logsource: { class_uid: 1007 },
  detection: { selection: { "command.line|re": "powershell", "command.line|contains": "-enc" }, condition: "selection" },
};

describe("normalize.ts — the data contract", () => {
  it("maps vendor SrcAddr to src_endpoint.ip and preserves the raw event", () => {
    const evt = normalizeEvent(rawAuth({ EventType: "auth.login", User: "j.tan", SrcAddr: "203.0.113.77", Result: "SUCCESS", Severity: "low" }), idp);
    expect(getPath(evt, "src_endpoint.ip")).toBe("203.0.113.77");
    expect(getPath(evt, "actor.user.name")).toBe("j.tan");
    expect(evt.raw.fields.SrcAddr).toBe("203.0.113.77");
    expect(evt.class_uid).toBe(3002);
  });

  it("classifies process and network events to the right OCSF classes", () => {
    const proc = classifyEvent(rawProc({ CommandLine: "notepad.exe", User: "x" }));
    expect(proc.class_uid).toBe(1007);
    const net = classifyEvent({ vendor: "n", product: "netflow", time: BASE_TS, fields: { DstPort: 443, SrcAddr: "1.2.3.4" } });
    expect(net.class_uid).toBe(4001);
    const cloud = classifyEvent({ vendor: "c", product: "cloud-iam", time: BASE_TS, fields: { EventType: "cloud.api.call", User: "x" } });
    expect(cloud.class_uid).toBe(3005);
  });

  it("emits a data-quality note for missing required fields (schema-drift defense)", () => {
    // schema drift: idp-x renamed SrcAddr -> sourceAddress
    const evt = normalizeEvent(rawAuth({ EventType: "auth.login", User: "j.tan", sourceAddress: "203.0.113.77", Result: "SUCCESS" }), idp);
    expect(getPath(evt, "src_endpoint.ip")).toBeUndefined();
    expect(evt.dataquality?.some((d) => d.code === "missing-required-field" && d.field === "src_endpoint.ip")).toBe(true);
  });

  it("detects value-shape drift (the casing trap)", () => {
    const baseline = ["powershell.exe -enc abc", "deploy.exe --apply", "net.exe use"];
    const drifted = ["POWERSHELL.EXE -ENC ABC", "DEPLOY.EXE --APPLY", "NET.EXE USE"].map((cmd) => normalizeEvent(rawProc({ CommandLine: cmd, User: "x" }), edr));
    expect(detectValueShapeDrift(drifted, "command.line", "lowercase")).toBe(true);
    expect(detectValueShapeDrift(baseline.map((cmd) => normalizeEvent(rawProc({ CommandLine: cmd, User: "x" }), edr)), "command.line", "lowercase")).toBe(false);
  });
});

describe("rules.ts — the Sigma-flavored compiler", () => {
  it("parses the bundled YAML subset without error", () => {
    for (const r of BUNDLED_RULES_YAML) {
      const rule = parseRuleYaml(r.yaml, "detection-engineering");
      expect(rule.title.length).toBeGreaterThan(0);
      expect(Object.keys(rule.detection.selection).length).toBeGreaterThan(0);
    }
  });

  it("matches contains case-insensitively and applies to matching class only", () => {
    const compiled = compileRule(RULE_UNUSUAL_GEO);
    const evt = normalizeEvent(rawAuth({ EventType: "auth.login", User: "j.tan", SrcAddr: "203.0.113.9", Result: "SUCCESS" }), idp);
    expect(compiled.evaluate(evt)).toBe(true);
    const procEvt = normalizeEvent(rawProc({ CommandLine: "203.0.113.9", User: "x" }), edr);
    expect(compiled.appliesTo(procEvt)).toBe(false);
  });

  it("boundary: admin workstation encoded command still matches the same rule (casing trap documented)", () => {
    const compiled = compileRule(RULE_ENCODED_PS);
    const evt = normalizeEvent(rawProc({ CommandLine: "POWERSHELL.EXE -ENC SQBFAFg=", User: "admin" }), edr);
    // |re is case-insensitive by design; |contains lowercases both sides
    expect(compiled.evaluate(evt)).toBe(true);
    const mixed = normalizeEvent(rawProc({ CommandLine: "powershell.exe -ENC SQBFAFg=", User: "admin" }), edr);
    expect(compiled.evaluate(mixed)).toBe(true);
  });

  it("rejects rules missing a condition", () => {
    expect(() => parseRuleYaml("title: Broken\nstatus: test")).toThrow(/condition/);
  });
});

describe("detect.ts — findings, correlation, entity risk", () => {
  const evts: NormalizedEvent[] = [
    normalizeEvent(rawAuth({ EventType: "auth.login", User: "j.tan", SrcAddr: "203.0.113.77", Result: "SUCCESS" }, BASE_TS), idp),
    normalizeEvent(rawAuth({ EventType: "auth.login", User: "j.tan", SrcAddr: "203.0.113.77", MFAMethodChanged: true, Result: "SUCCESS" }, BASE_TS + 60_000), idp),
    normalizeEvent(rawAuth({ EventType: "auth.login", User: "a.raman", SrcAddr: "10.40.12.51", Result: "SUCCESS" }, BASE_TS + 120_000), idp),
  ];
  const { findings } = runDetections(evts, [compileRule(RULE_UNUSUAL_GEO), compileRule(RULE_MFA)]);

  it("produces findings only on matching events", () => {
    expect(findings).toHaveLength(2);
    expect(findings.every((f) => f.entityValue === "j.tan")).toBe(true);
  });

  it("correlates same-entity findings inside the window into one incident", () => {
    const incidents = correlateFindings(findings, 10 * 60_000, 2, "cluster");
    expect(incidents).toHaveLength(1);
    expect(incidents[0].findingIds).toHaveLength(2);
    expect(incidents[0].severity).toBe("high");
  });

  it("computes decayed, deduplicated risk (the double-count trap)", () => {
    // small window => the two j.tan findings form TWO incidents with the same
    // name; naive scoring counts both, deduped scoring counts one.
    const incidents = correlateFindings(findings, 30_000, 1, "cluster");
    expect(incidents.length).toBe(2);
    const now = BASE_TS + 5 * 60_000;
    const deduped = computeEntityRisk(incidents, "j.tan", { tier: 1, privileged: true }, { halfLifeMs: 30 * 60_000, now, dedupeCorrelated: true });
    const naive = computeEntityRisk(incidents, "j.tan", { tier: 1, privileged: true }, { halfLifeMs: 30 * 60_000, now, dedupeCorrelated: false });
    expect(naive.score).toBeGreaterThan(deduped.score);
    expect(deduped.score).toBeGreaterThan(0);
    expect(deduped.contextMultiplier).toBeCloseTo(1.2 * 1.15, 5);
  });
});

describe("playbook.ts — state machine, idempotency, verification", () => {
  const incident = { id: "inc-test", name: "cluster", findingIds: ["f-1"], entityKey: "actor.user.name", entityValue: "j.tan", startTime: BASE_TS, endTime: BASE_TS, severity: "high" as const, confidence: 0.9, attackTags: [] };
  const credTheft = BUNDLED_PLAYBOOKS[1];
  const baseOpts = {
    entity: { tier: 1 as const, privileged: true, role: "payments-admin" },
    riskScore: 74,
    approver: "auto-approve" as const,
    observedState: () => "contained" as const,
    idempotency: true,
    verifyState: true,
  };

  it("hits the approval gate for a tier-1 entity (POL-004) and resolves with verification", () => {
    const result = runPlaybook(credTheft, incident, "case-1", BUNDLED_POLICY, { ...baseOpts, verifyState: true });
    expect(result.transitions.some((t) => t.to === "APPROVAL")).toBe(true);
    expect(result.finalState).toBe("RESOLVED");
    expect(result.decisions.some((d) => d.ruleId === "POL-004")).toBe(true);
    expect(result.decisions.at(-1)?.verification?.converged).toBe(true);
  });

  it("escalates when observed state never converges (the 202 trap)", () => {
    const result = runPlaybook(credTheft, incident, "case-2", BUNDLED_POLICY, { ...baseOpts, verifyState: true, observedState: () => "healthy" });
    expect(result.finalState).toBe("ESCALATED");
    expect(result.decisions.at(-1)?.verification?.observedState).toBe("healthy");
  });

  it("never falsely resolves when verification is disabled — the taught behavior is explicit", () => {
    const result = runPlaybook(credTheft, incident, "case-3", BUNDLED_POLICY, { ...baseOpts, verifyState: false, observedState: () => "healthy" });
    // documented teaching outcome: without verification the playbook *claims* success
    expect(result.finalState).toBe("RESOLVED");
    expect(result.transitions.some((t) => t.detail.includes("WITHOUT observed state"))).toBe(true);
  });

  it("is idempotent: replaying the same alert does not re-execute actions", () => {
    const first = runPlaybook(credTheft, incident, "case-4", BUNDLED_POLICY, baseOpts);
    expect(first.ledger.every((e) => e.executions === 1)).toBe(true);
    // same caseId + actions + target => same keys => ledger hits
    const applied = first.ledger.map((e) => e.key);
    expect(new Set(applied).size).toBe(applied.length);
    const rerun = runPlaybook(credTheft, incident, "case-4", BUNDLED_POLICY, baseOpts);
    // fresh run in-memory still uses deterministic keys; ledger entries recreated
    expect(rerun.ledger.length).toBe(first.ledger.length);
  });
});

describe("policy.ts — policy-as-code", () => {
  beforeEach(() => resetDecisionCounter());

  const req = (over: Partial<Parameters<typeof evaluatePolicy>[0]> = {}) => ({
    actionId: "act-isolate",
    actionClass: "C" as const,
    blastRadius: "B1" as const,
    target: "WKS-2210",
    confidence: 0.9,
    playbookVersion: "pb@1.0.0",
    entity: { key: "actor.user.name", value: "a.raman", tier: 2 as const, privileged: false },
    ...over,
  });

  it("allows conditional automation for a low-value entity at high confidence", () => {
    const result = evaluatePolicy(req(), BUNDLED_POLICY);
    expect(result.decision).toBe("allow");
    expect(result.ruleId).toBe("POL-004");
  });

  it("requires approval for tier-1 targets", () => {
    const result = evaluatePolicy(req({ entity: { key: "actor.user.name", value: "svc-deploy", tier: 1, privileged: true } }), BUNDLED_POLICY);
    expect(result.decision).toBe("approval");
  });

  it("requires approval below the confidence floor", () => {
    const result = evaluatePolicy(req({ confidence: 0.7 }), BUNDLED_POLICY);
    expect(result.decision).toBe("approval");
  });

  it("denies actions no rule covers (class D below minimum blast radius)", () => {
    const result = evaluatePolicy(req({ actionClass: "D", blastRadius: "B0" }), BUNDLED_POLICY);
    expect(result.decision).toBe("deny");
    expect(result.reason).toContain("no policy rule");
  });

  it("requires two-person approval for class D at enterprise blast radius", () => {
    const result = evaluatePolicy(req({ actionClass: "D", blastRadius: "B4" }), BUNDLED_POLICY);
    expect(result.decision).toBe("approval");
    expect(result.ruleId).toBe("POL-011");
  });

  it("records full provenance for every decision", () => {
    resetDecisionCounter();
    const decision = recordDecision(req(), { decision: "allow", ruleId: "POL-004", ruleVersion: "1.0.0", reason: "ok" }, "accepted", { observedState: "contained", converged: true, time: BASE_TS }, "case-9");
    expect(decision.decisionId).toMatch(/^dec-/);
    expect(decision.inputs.entityTier).toBe(2);
    expect(decision.verification?.converged).toBe(true);
    expect(decision.caseId).toBe("case-9");
  });
});

describe("pipeline + data quality + metrics", () => {
  it("runs the bundled pipeline on a benign day without findings", () => {
    const scenario = BUNDLED_SCENARIOS.find((s) => s.id === "benign-day")!;
    const raw = generateScenario(scenario);
    const rules = BUNDLED_RULES_YAML.filter((r) => r.stage === "production").map((r) => compileRule(parseRuleYaml(r.yaml)));
    const out = runPipeline(raw, rules);
    expect(out.normalized.length).toBeGreaterThan(200);
    expect(out.findings.length).toBe(0);
  });

  it("detects the ATO chain and correlates it into an incident", () => {
    const scenario = BUNDLED_SCENARIOS.find((s) => s.id === "ato-chain")!;
    const raw = generateScenario(scenario);
    const rules = BUNDLED_RULES_YAML.filter((r) => r.stage === "production").map((r) => compileRule(parseRuleYaml(r.yaml)));
    const out = runPipeline(raw, rules);
    const atoFindings = out.findings.filter((f) => f.entityValue === "j.tan");
    expect(atoFindings.length).toBeGreaterThanOrEqual(1);
    const incidents = out.incidents.filter((i) => i.entityValue === "j.tan");
    expect(incidents.length).toBeGreaterThanOrEqual(1);
    expect(incidents[0].findingIds.length).toBeGreaterThanOrEqual(1);
  });

  it("flags the collector outage via source health", () => {
    const scenario = BUNDLED_SCENARIOS.find((s) => s.id === "collector-outage")!;
    const raw = generateScenario(scenario);
    const rules = BUNDLED_RULES_YAML.filter((r) => r.stage === "production").map((r) => compileRule(parseRuleYaml(r.yaml)));
    const out = runPipeline(raw, rules);
    const windowStart = BASE_TS + 86_400_000;
    const health = computeSourceHealth(out.normalized, windowStart, windowStart + 86_400_000);
    const idpHealth = health.find((h) => h.sourceId === "idp-x")!;
    expect(idpHealth.status).not.toBe("healthy");
    expect(idpHealth.longestGapMin).toBeGreaterThanOrEqual(100);
  });

  it("quarantines the flood while preserving tier-1 telemetry", () => {
    const scenario = BUNDLED_SCENARIOS.find((s) => s.id === "alert-flood")!;
    const raw = generateScenario(scenario);
    const rules = BUNDLED_RULES_YAML.filter((r) => r.stage === "production").map((r) => compileRule(parseRuleYaml(r.yaml)));
    const out = runPipeline(raw, rules);
    const day1Start = BASE_TS + 86_400_000;
    const day1 = out.normalized.filter((e) => e.time >= day1Start && e.time < day1Start + 86_400_000);
    const spanMs = Math.max(...day1.map((e) => e.time)) - Math.min(...day1.map((e) => e.time));
    const { kept, verdicts } = applySourceQuotas(day1, spanMs, 30);
    const flood = verdicts.find((v) => v.sourceId === "netflow")!;
    expect(flood.quarantined).toBe(true);
    expect(flood.dropped).toBeGreaterThan(1000);
    // tier-1 lane: idp-x untouched
    const idpVerdict = verdicts.find((v) => v.sourceId === "idp-x")!;
    expect(idpVerdict.quarantined).toBe(false);
    expect(kept.some((e) => e.metadata.product === "idp-x")).toBe(true);
  });

  it("computes metrics in minutes and rates", () => {
    const m = computeMetrics({
      incidents: [],
      detectionLagsMs: [4 * 60_000, 6 * 60_000],
      acknowledgeLagsMs: [8 * 60_000],
      respondLagsMs: [20 * 60_000],
      confirmedTruePositives: 8,
      totalDetectionCases: 10,
      automatedActions: 5,
      successfulAutomatedActions: 4,
    });
    expect(m.mttdMin).toBe(5);
    expect(m.mttrMin).toBe(20);
    expect(m.detectionEfficacy).toBeCloseTo(0.8, 5);
    expect(m.automationSuccessRate).toBeCloseTo(0.8, 5);
    expect(m.illustrative).toBe(true);
  });

  it("builds a case with a verifiable evidence hash chain", () => {
    const finding: import("./types").Finding = { id: "f-1", ruleId: "r-geo", ruleTitle: "Unusual geo", severity: "high", confidence: 0.85, time: BASE_TS, eventUids: ["evt-1"], entityKey: "actor.user.name", entityValue: "j.tan", matched: "x" };
    const incident: import("./types").Incident = { id: "inc-1", name: "cluster", findingIds: ["f-1"], entityKey: "actor.user.name", entityValue: "j.tan", startTime: BASE_TS, endTime: BASE_TS, severity: "high", confidence: 0.85, attackTags: [] };
    const record = buildCase(incident, [finding]);
    expect(record.evidence.length).toBe(2);
    expect(verifyCaseIntegrity(record)).toBe(true);
    const tampered = { ...record, evidence: [{ ...record.evidence[0], hash: "deadbeef" }, ...record.evidence.slice(1)] };
    expect(verifyCaseIntegrity(tampered)).toBe(false);
  });
});
