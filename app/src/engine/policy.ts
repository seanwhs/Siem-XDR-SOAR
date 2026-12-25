/**
 * policy.ts — Module 10 in code: policy-as-code for response.
 * Evaluates an action request against versioned rules; every decision is
 * returned WITH a provenance record so investigations can answer "why".
 */
import type { ActionClass, BlastRadius, DecisionRecord, EntityContext, PolicyDecision, PolicyRule } from "./types";

const BR_ORDER: Record<BlastRadius, number> = { B0: 0, B1: 1, B2: 2, B3: 3, B4: 4 };

let decisionCounter = 0;
export function resetDecisionCounter(): void {
  decisionCounter = 0;
}

export interface ActionRequest {
  actionId: string;
  actionClass: ActionClass;
  blastRadius: BlastRadius;
  target: string;
  confidence: number;
  playbookVersion: string;
  entity: EntityContext;
  riskScore?: number;
}

export interface PolicyResult {
  decision: PolicyDecision;
  ruleId: string;
  ruleVersion: string;
  reason: string;
}

export function evaluatePolicy(request: ActionRequest, rules: PolicyRule[], policyVersion = "1.0.0"): PolicyResult {
  // matching rule: same action class, blast radius within bounds
  const candidates = rules.filter(
    (r) =>
      r.actionClass === request.actionClass &&
      (r.blastRadiusMax === undefined || BR_ORDER[request.blastRadius] <= BR_ORDER[r.blastRadiusMax]) &&
      (r.minBlastRadius === undefined || BR_ORDER[request.blastRadius] >= BR_ORDER[r.minBlastRadius]),
  );
  if (candidates.length === 0) {
    return { decision: "deny", ruleId: "no-match", ruleVersion: policyVersion, reason: `no policy rule covers class ${request.actionClass} at ${request.blastRadius}` };
  }
  // most specific rule: smallest max blast radius wins
  candidates.sort((a, b) => (a.blastRadiusMax !== undefined && b.blastRadiusMax !== undefined ? BR_ORDER[a.blastRadiusMax] - BR_ORDER[b.blastRadiusMax] : 0));
  const rule = candidates[0];

  if (rule.minConfidence !== undefined && request.confidence < rule.minConfidence) {
    return { decision: "approval", ruleId: rule.id, ruleVersion: policyVersion, reason: `confidence ${request.confidence} below required ${rule.minConfidence}` };
  }
  if (rule.targetNotIn) {
    for (const cond of rule.targetNotIn) {
      if (cond.tier !== undefined && request.entity.tier <= cond.tier) {
        return { decision: "approval", ruleId: rule.id, ruleVersion: policyVersion, reason: `target tier ${request.entity.tier} matches protected set` };
      }
      if (cond.role !== undefined && request.entity.role === cond.role) {
        return { decision: "approval", ruleId: rule.id, ruleVersion: policyVersion, reason: `target role '${request.entity.role}' matches protected set` };
      }
    }
  }
  if (rule.approval === "none" || rule.approval === "single-analyst") {
    // conditional automation: conditions met and target not protected
    return { decision: "allow", ruleId: rule.id, ruleVersion: policyVersion, reason: "meets conditional-automation criteria" };
  }
  return { decision: "approval", ruleId: rule.id, ruleVersion: policyVersion, reason: `rule ${rule.id} requires ${rule.approval} approval` };
}

/** Record decision provenance (Module 10.5). */
export function recordDecision(
  request: ActionRequest,
  result: PolicyResult,
  controlPlaneResult: string,
  verification?: DecisionRecord["verification"],
  caseId?: string,
): DecisionRecord {
  decisionCounter += 1;
  return {
    decisionId: `dec-${decisionCounter.toString(16).padStart(5, "0")}`,
    caseId,
    actionId: request.actionId,
    target: request.target,
    confidence: request.confidence,
    ruleId: result.ruleId,
    ruleVersion: result.ruleVersion,
    playbookVersion: request.playbookVersion,
    result: result.decision,
    controlPlaneResult,
    verification,
    time: Date.now(),
    inputs: { riskScore: request.riskScore, entityTier: request.entity.tier, privileged: request.entity.privileged },
  };
}
