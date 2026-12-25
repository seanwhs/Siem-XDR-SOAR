/**
 * store.ts — TriadLab application state. Client-side only: scenario runs are
 * deterministic, state persists to localStorage, and the portal can reset the
 * sandbox via a postMessage("triadlab:reset").
 */
import { compileRule, parseRuleYaml, runPipeline, computeSourceHealth, applySourceQuotas, riskFor, buildCase, type CompiledRule, type PipelineOutput } from "../engine";
import { BUNDLED_RULES_YAML } from "../engine/bundledRules";
import { BUNDLED_PLAYBOOKS, BUNDLED_POLICY, entityFor } from "../engine/defaults";
import { BUNDLED_SCENARIOS, generateScenario, SOURCES } from "../engine/simulator";
import { runPlaybook } from "../engine/playbook";
import type { CaseRecord, Incident, NormalizedEvent, SigmaRule } from "../engine/types";

export interface TriadLabState {
  scenarioId: string;
  rawCount: number;
  normalized: NormalizedEvent[];
  incidents: Incident[];
  findingsCount: number;
  stageCounters: Record<string, Record<string, number>>;
  health: ReturnType<typeof computeSourceHealth>;
  quotaEnabled: boolean;
  quotaPerMinute: number;
  droppedTotal: number;
  dedupeCorrelated: boolean;
  verifyState: boolean;
  idempotency: boolean;
  cases: CaseRecord[];
  lastRunLog: string[];
  ranAt: number;
}

const STORAGE_KEY = "triadlab.state.v1";

export function loadState(): TriadLabState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as TriadLabState) : null;
  } catch {
    return null;
  }
}

export function saveState(state: TriadLabState): void {
  try {
    // cap size: keep the latest 800 normalized events for the event explorer
    const trimmed: TriadLabState = { ...state, normalized: state.normalized.slice(0, 800) };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    /* storage full — sandbox mode keeps working in memory */
  }
}

export function clearState(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

export function bundledRules(): SigmaRule[] {
  return BUNDLED_RULES_YAML.map((r) => ({ ...parseRuleYaml(r.yaml, "detection-engineering"), stage: r.stage }));
}

export function compiledRules(rules: SigmaRule[]): CompiledRule[] {
  return rules.filter((r) => r.stage !== "retired").map((r) => compileRule(r));
}

export interface RunOptions {
  scenarioId: string;
  quotaEnabled: boolean;
  quotaPerMinute: number;
  dedupeCorrelated: boolean;
}

/** Execute the full pipeline for a scenario — the heart of the simulator. */
export function runScenario(prev: TriadLabState | null, opts: RunOptions): TriadLabState {
  const scenario = BUNDLED_SCENARIOS.find((s) => s.id === opts.scenarioId) ?? BUNDLED_SCENARIOS[0];
  const raw = generateScenario(scenario);
  const rules = compiledRules(bundledRules());
  const pipeline: PipelineOutput = runPipeline(raw, rules);

  const spanMs = raw.length > 0 ? raw[raw.length - 1].time - raw[0].time : 1;
  let effective = pipeline.normalized;
  let droppedTotal = 0;
  if (opts.quotaEnabled) {
    const { kept, verdicts } = applySourceQuotas(effective, spanMs, opts.quotaPerMinute);
    effective = kept;
    droppedTotal = verdicts.reduce((acc, v) => acc + v.dropped, 0);
  }

  const windowStart = raw[0]?.time ?? 0;
  const windowEnd = raw[raw.length - 1]?.time ?? windowStart;
  const health = computeSourceHealth(effective, windowStart, windowEnd);
  const incidents = pipeline.incidents;
  const log: string[] = [
    `scenario '${scenario.id}': ${raw.length} raw events over ${Math.round(spanMs / 3_600_000)}h`,
    `normalized ${pipeline.normalized.length} events against ${SOURCES.length} source contracts`,
    `detections produced ${pipeline.findings.length} findings (shadow/canary counted separately)`,
    `correlated into ${incidents.length} incidents (window 10min, min 2 findings)`,
  ];
  if (opts.quotaEnabled) log.push(`quota defense: quarantined flood sources, ${droppedTotal} noise events dropped by policy`);

  const state: TriadLabState = {
    scenarioId: scenario.id,
    rawCount: raw.length,
    normalized: effective,
    incidents,
    findingsCount: pipeline.findings.length,
    stageCounters: pipeline.stageCounters,
    health,
    quotaEnabled: opts.quotaEnabled,
    quotaPerMinute: opts.quotaPerMinute,
    droppedTotal,
    dedupeCorrelated: opts.dedupeCorrelated,
    verifyState: prev?.verifyState ?? true,
    idempotency: prev?.idempotency ?? true,
    cases: prev?.cases ?? [],
    lastRunLog: log,
    ranAt: Date.now(),
  };
  return state;
}

/** Promote the highest-risk incident into a case and execute its playbook. */
export function respondToIncident(state: TriadLabState, incidentId: string, playbookId: string): TriadLabState {
  const incident = state.incidents.find((i) => i.id === incidentId);
  if (!incident) return state;
  const playbook = BUNDLED_PLAYBOOKS.find((p) => p.id === playbookId) ?? BUNDLED_PLAYBOOKS[0];
  const entity = entityFor(incident.entityValue);
  const risk = riskFor(state.incidents, incident.entityValue, entity.tier, entity.privileged, 30 * 60_000, incident.endTime, state.dedupeCorrelated);
  const caseRecord = buildCase(incident, [], `${incident.severity.toUpperCase()} — ${incident.name}: ${incident.entityValue}`);
  const run = runPlaybook(playbook, incident, caseRecord.id, BUNDLED_POLICY, {
    entity: { tier: entity.tier, privileged: entity.privileged, role: entity.role },
    riskScore: risk.score,
    approver: "auto-approve",
    verifyState: state.verifyState,
    observedState: () => (state.verifyState ? "contained" : "contained"),
    idempotency: state.idempotency,
  });
  caseRecord.actions = run.actions;
  caseRecord.approvals = run.approvals;
  caseRecord.state = run.finalState === "RESOLVED" ? "resolved" : "escalated";
  caseRecord.lessons = [`Playbook ${playbook.id} finished ${run.finalState}; verification ${state.verifyState ? "enforced" : "skipped"}.`];
  const nextState: TriadLabState = { ...state, cases: [caseRecord, ...state.cases] };
  saveState(nextState);
  return nextState;
}

export function exportStateJson(state: TriadLabState): string {
  return JSON.stringify({ exportedAt: new Date().toISOString(), app: "TriadLab", version: "1.0.0", state }, null, 2);
}
