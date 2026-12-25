/**
 * playbook.ts — Modules 9–10 in code: the playbook state machine runner with
 * idempotency ledger, approval gates, verification of observed state, and
 * escalation as a first-class outcome.
 */
import type { ActionLedgerEntry, CaseRecord, DecisionRecord, EntityContext, Incident, Playbook, PlaybookState, PolicyRule, ResponseAction } from "./types";
import { evaluatePolicy, recordDecision, type ActionRequest } from "./policy";
import { hashCode } from "./rules";

export interface PlaybookRunOptions {
  entity: { tier: 1 | 2 | 3; privileged: boolean; role?: string };
  riskScore: number;
  /** simulate the human approver for gates raised by policy */
  approver: "auto-approve" | "auto-deny";
  /** Module 10: verify observed state before declaring success */
  verifyState: boolean;
  /** observed state reported by the (simulated) control plane */
  observedState: () => "contained" | "healthy" | "pending";
  idempotency: boolean;
}

export interface PlaybookRunResult {
  finalState: PlaybookState;
  transitions: Array<{ from: PlaybookState; to: PlaybookState; detail: string }>;
  ledger: ActionLedgerEntry[];
  decisions: DecisionRecord[];
  actions: CaseRecord["actions"];
  approvals: CaseRecord["approvals"];
}

function defaultKey(caseId: string, actionId: string, target: string): string {
  return `k-${Math.abs(hashCode(`${caseId}:${actionId}:${target}`)).toString(16)}`;
}

const CHAIN: Partial<Record<PlaybookState, PlaybookState>> = {
  DETECTED: "ENRICHING",
  ENRICHING: "TRIAGED",
  TRIAGED: "AUTO-ACT",
  "AUTO-ACT": "EXECUTING",
  EXECUTING: "VERIFYING",
};

function advance(state: PlaybookState): PlaybookState {
  return CHAIN[state] ?? "VERIFYING";
}

/**
 * Execute a playbook for one incident. Deterministic: no wall-clock sleeps —
 * the simulated control plane is polled synchronously.
 */
export function runPlaybook(
  playbook: Playbook,
  incident: Incident,
  caseId: string,
  policyRules: PolicyRule[],
  opts: PlaybookRunOptions,
): PlaybookRunResult {
  const transitions: PlaybookRunResult["transitions"] = [];
  const ledger: ActionLedgerEntry[] = [];
  const decisions: DecisionRecord[] = [];
  const actions: CaseRecord["actions"] = [];
  const approvals: CaseRecord["approvals"] = [];
  const entity: EntityContext = { key: incident.entityKey, value: incident.entityValue, tier: opts.entity.tier, privileged: opts.entity.privileged, role: opts.entity.role };
  const approvedActions = new Set<string>();
  let pendingApprovalAction: ResponseAction | undefined;

  const ledgerFor = (key: string): ActionLedgerEntry => {
    const existing = ledger.find((e) => e.key === key);
    if (existing) return existing;
    const entry: ActionLedgerEntry = { key, firstExecuted: Date.now(), executions: 0, lastResult: "applied" };
    ledger.push(entry);
    return entry;
  };

  let state: PlaybookState = "DETECTED";
  transitions.push({ from: "DETECTED", to: "DETECTED", detail: `incident ${incident.id} (${incident.severity}) on ${incident.entityValue}` });

  let executedVerificationRequiringAction = false;
  const maxSteps = 24;
  let step = 0;
  while (state !== "RESOLVED" && state !== "ESCALATED" && step < maxSteps) {
    step += 1;
    const stepDef = playbook.steps.find((s) => s.state === state);
    const nextState = advance(state);

    if (state === "APPROVAL") {
      const action = pendingApprovalAction;
      const approved = opts.approver === "auto-approve";
      approvals.push({ time: Date.now(), approver: "analyst (simulated)", decision: approved ? "approved" : "denied" });
      transitions.push({ from: "APPROVAL", to: approved ? "EXECUTING" : "ESCALATED", detail: approved ? `human approved ${action?.name ?? "action"}` : "human denied — escalate with context" });
      state = approved ? "EXECUTING" : "ESCALATED";
      continue;
    }

    if (state === "VERIFYING") {
      if (!executedVerificationRequiringAction) {
        transitions.push({ from: "VERIFYING", to: "RESOLVED", detail: "no verification-requiring actions — resolve on review" });
        state = "RESOLVED";
        continue;
      }
      if (!opts.verifyState) {
        // The Trap Lab: success declared on request acknowledgment alone.
        transitions.push({ from: "VERIFYING", to: "RESOLVED", detail: "verifyState=off — success declared WITHOUT observed state" });
        state = "RESOLVED";
        continue;
      }
      const observed = opts.observedState();
      const converged = observed === "contained";
      const lastDecision = decisions[decisions.length - 1];
      if (lastDecision) {
        lastDecision.verification = { observedState: observed, converged, time: Date.now() };
      }
      transitions.push({ from: "VERIFYING", to: converged ? "RESOLVED" : "ESCALATED", detail: `observed state '${observed}' ${converged ? "matches desired" : "does NOT converge — escalate"}` });
      state = converged ? "RESOLVED" : "ESCALATED";
      continue;
    }

    const action = stepDef?.action as ResponseAction | undefined;
    if (action) {
      if (!approvedActions.has(action.id)) {
        const request: ActionRequest = {
          actionId: action.id,
          actionClass: action.actionClass,
          blastRadius: action.blastRadius,
          target: incident.entityValue,
          confidence: incident.confidence,
          playbookVersion: `${playbook.id}@1.0.0`,
          entity,
          riskScore: opts.riskScore,
        };
        const result = evaluatePolicy(request, policyRules);
        const decision = recordDecision(request, result, "control-plane (simulated)", undefined, caseId);
        decisions.push(decision);

        if (result.decision === "deny") {
          transitions.push({ from: state, to: "ESCALATED", detail: `policy deny (${result.ruleId}): ${result.reason}` });
          state = "ESCALATED";
          continue;
        }
        if (result.decision === "approval") {
          approvals.push({ time: Date.now(), approver: "policy engine", decision: `approval required: ${result.reason}` });
          approvedActions.add(action.id);
          pendingApprovalAction = action;
          transitions.push({ from: state, to: "APPROVAL", detail: `${result.ruleId}: ${result.reason}` });
          state = "APPROVAL";
          continue;
        }
        transitions.push({ from: state, to: state, detail: `policy allow (${result.ruleId})` });
      } else {
        transitions.push({ from: state, to: state, detail: "approved by human gate" });
      }

      const key = playbook.idempotencyKey ? playbook.idempotencyKey(caseId, action, incident.entityValue) : defaultKey(caseId, action.id, incident.entityValue);
      const entry = ledgerFor(key);
      if (opts.idempotency && entry.executions > 0) {
        entry.executions += 1;
        entry.lastResult = "already-applied";
        actions.push({ time: Date.now(), action: action.name, class: action.actionClass, result: "already-applied, skipping (idempotent)" });
        transitions.push({ from: state, to: nextState, detail: `ledger hit ${key} — skipped` });
      } else {
        entry.executions += 1;
        entry.lastResult = "applied";
        if (action.requiresVerification) executedVerificationRequiringAction = true;
        actions.push({ time: Date.now(), action: action.name, class: action.actionClass, result: `control-plane accepted (${action.actionClass}, ${action.blastRadius})` });
      }
      state = nextState;
      continue;
    }

    transitions.push({ from: state, to: nextState, detail: "state transition" });
    state = nextState;
  }

  if (state !== "RESOLVED" && state !== "ESCALATED") {
    transitions.push({ from: state, to: "ESCALATED", detail: "max steps reached — escalate" });
    state = "ESCALATED";
  }
  return { finalState: state, transitions, ledger, decisions, actions, approvals };
}
