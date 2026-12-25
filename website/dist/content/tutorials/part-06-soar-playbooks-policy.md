# Part 6 — SOAR: Playbooks, Policy-as-Code, and the 202 Trap

> **Status: Completed — see `app/src/engine/policy.ts` and `app/src/engine/playbook.ts`, with bundled definitions in `defaults.ts`. | Active: reading. | Next: [Part 7 — Metrics & the Full Pipeline](part-07-metrics-pipeline.md)**

**The Target:** `evaluatePolicy(request, rules)` → `allow | approval | deny` with a provenance record; `runPlaybook(playbook, incident, caseId, rules, opts)` → the full state machine walk with idempotency ledger, approval gates, and observed-state verification.

**The Concept:** Module 10 in one sentence: **automation success is a verified state transition, not a successful API call.** The runner therefore distinguishes desired state (policy intent), requested state (the action we sent), and observed state (what the control plane reports) — and escalation is a *first-class outcome*, not a failure.

**The Implementation (1) — policy-as-code.** Rules are data (`PolicyRule[]`), matched by action class and blast radius, with the most specific rule winning:

```typescript
const candidates = rules.filter(
  (r) =>
    r.actionClass === request.actionClass &&
    (r.blastRadiusMax === undefined || BR_ORDER[request.blastRadius] <= BR_ORDER[r.blastRadiusMax]) &&
    (r.minBlastRadius === undefined || BR_ORDER[request.blastRadius] >= BR_ORDER[r.minBlastRadius]),
);
if (candidates.length === 0) {
  return { decision: "deny", ruleId: "no-match", ruleVersion: policyVersion, reason: `no policy rule covers class ${request.actionClass} at ${request.blastRadius}` };
}
```

Then the layered checks: below `minConfidence` → approval; target in a protected set (tier 1, executive role) → approval; `POL-011`'s two-person rule → approval; otherwise conditional automation allows. Every branch returns a *reason string* — explainability is a return type, not a hope. `recordDecision` captures the ten provenance fields from Module 10.5 (decision ID, action, target, confidence, rule + versions, result, control result, verification, timestamp, inputs).

**The Implementation (2) — the state-machine runner.** The chain is explicit:

```typescript
const CHAIN: Partial<Record<PlaybookState, PlaybookState>> = {
  DETECTED: "ENRICHING",
  ENRICHING: "TRIAGED",
  TRIAGED: "AUTO-ACT",
  "AUTO-ACT": "EXECUTING",
  EXECUTING: "VERIFYING",
};
```

Three behaviors make it safe:

- **Approval gates.** When policy says `approval`, the runner parks in `APPROVAL`, records the gate, and resumes (or escalates on denial) — the human is inside the loop, not watching it from outside.
- **Idempotency ledger.** Every action executes under a deterministic key: `pb-cred:<caseId>:<actionId>:<target>`. A replay hits the ledger and resolves as `already-applied, skipping (idempotent)` — Module 9's trap, fixed structurally.
- **Verification.** After any verification-requiring action, `VERIFYING` consults `opts.observedState()`. With `verifyState: false` the runner *explicitly* resolves without checking — the exact 202-trap behavior, preserved as a testable teaching mode:

```typescript
if (!opts.verifyState) {
  transitions.push({ from: "VERIFYING", to: "RESOLVED", detail: "verifyState=off — success declared WITHOUT observed state" });
  state = "RESOLVED";
  continue;
}
const observed = opts.observedState();
const converged = observed === "contained";
// non-convergence => ESCALATED with the discrepancy recorded in provenance
```

**The Implementation (3) — bundled playbooks as data.** `defaults.ts` defines `pb-phish-triage` (Level 2), `pb-cred-theft` (Level 3, with the approval gate that fires for tier-1 entities), and `pb-malware-contain` (Level 4) — each a `Playbook` object with steps, `maxBlastRadius`, and its idempotency key function. Because they are data, the Workbook's "annotate each state with its safety property" lab works directly on the JSON.

**The Verification:**

```typescript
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
});
```

A stub control plane that 202s but never confirms produces an **escalated** case, never a resolved one — the Module 10 Trap Lab, executable in 30 milliseconds.
