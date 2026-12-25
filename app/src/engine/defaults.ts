/**
 * defaults.ts — bundled playbooks, response policy, and entity context
 * (Modules 9–10). These are data, which makes them diffable and testable.
 */
import type { EntityContext, Playbook, PolicyRule, ResponseAction } from "./types";

export const ACTIONS: Record<string, ResponseAction> = {
  enrich: { id: "act-enrich", name: "Gather enrichment (reputation, asset, identity)", actionClass: "A", blastRadius: "B0", requiresVerification: false },
  notify: { id: "act-notify", name: "Notify SOC channel", actionClass: "A", blastRadius: "B0", requiresVerification: false },
  revokeSessions: { id: "act-revoke", name: "Revoke active sessions", actionClass: "B", blastRadius: "B1", requiresVerification: true },
  disableAccount: { id: "act-disable", name: "Disable account", actionClass: "C", blastRadius: "B1", requiresVerification: true },
  isolateEndpoint: { id: "act-isolate", name: "Isolate endpoint", actionClass: "C", blastRadius: "B1", requiresVerification: true },
  blockIndicator: { id: "act-block", name: "Block indicator at firewall", actionClass: "B", blastRadius: "B2", requiresVerification: true },
  resetCredential: { id: "act-reset", name: "Force credential reset", actionClass: "C", blastRadius: "B1", requiresVerification: true },
};

export const BUNDLED_PLAYBOOKS: Playbook[] = [
  {
    id: "pb-phish-triage",
    name: "Phishing Triage (Level 2 — enrichment automated, decisions manual)",
    trigger: { minSeverity: "medium" },
    steps: [
      { state: "DETECTED" },
      { state: "ENRICHING", action: ACTIONS.enrich },
      { state: "TRIAGED", action: ACTIONS.notify },
      { state: "AUTO-ACT" },
      { state: "EXECUTING" },
      { state: "VERIFYING" },
    ],
    maxBlastRadius: "B0",
    idempotencyKey: (caseId, action, target) => `pb-phish:${caseId}:${action.id}:${target}`,
  },
  {
    id: "pb-cred-theft",
    name: "Credential Theft Response (Level 3 — conditional automation + approval gate)",
    trigger: { incidentName: "Multi-signal entity cluster", minSeverity: "high" },
    steps: [
      { state: "DETECTED" },
      { state: "ENRICHING", action: ACTIONS.enrich },
      { state: "TRIAGED" },
      { state: "AUTO-ACT", action: ACTIONS.revokeSessions },
      { state: "EXECUTING", action: ACTIONS.disableAccount },
      { state: "VERIFYING" },
    ],
    maxBlastRadius: "B1",
    idempotencyKey: (caseId, action, target) => `pb-cred:${caseId}:${action.id}:${target}`,
  },
  {
    id: "pb-malware-contain",
    name: "Malware Containment (Level 4 — closed loop on high confidence)",
    trigger: { minSeverity: "critical" },
    steps: [
      { state: "DETECTED" },
      { state: "ENRICHING", action: ACTIONS.enrich },
      { state: "TRIAGED" },
      { state: "AUTO-ACT", action: ACTIONS.isolateEndpoint },
      { state: "EXECUTING", action: ACTIONS.blockIndicator },
      { state: "VERIFYING" },
    ],
    maxBlastRadius: "B2",
    idempotencyKey: (caseId, action, target) => `pb-mal:${caseId}:${action.id}:${target}`,
  },
];

export const BUNDLED_POLICY: PolicyRule[] = [
  { id: "POL-001", actionClass: "A", blastRadiusMax: "B2", approval: "none", rollback: "not-applicable", onDeny: "skip" },
  { id: "POL-002", actionClass: "B", blastRadiusMax: "B2", minConfidence: 0.8, approval: "none", rollback: "documented", onDeny: "escalate" },
  {
    id: "POL-004",
    actionClass: "C",
    blastRadiusMax: "B1",
    minConfidence: 0.85,
    targetNotIn: [{ tier: 1 }, { role: "executive" }],
    approval: "single-analyst",
    rollback: "documented",
    onDeny: "escalate",
  },
  { id: "POL-011", actionClass: "D", minBlastRadius: "B3", approval: "two-person", rollback: "documented", onDeny: "escalate" },
];

export const ENTITY_CONTEXTS: Record<string, EntityContext> = {
  "j.tan": { key: "actor.user.name", value: "j.tan", tier: 1, privileged: true, role: "payments-admin" },
  "a.raman": { key: "actor.user.name", value: "a.raman", tier: 2, privileged: false, role: "developer" },
  "m.chen": { key: "actor.user.name", value: "m.chen", tier: 2, privileged: false, role: "analyst" },
  "svc-deploy": { key: "actor.user.name", value: "svc-deploy", tier: 1, privileged: true, role: "service-deploy" },
  "svc-backup": { key: "actor.user.name", value: "svc-backup", tier: 1, privileged: true, role: "service-backup" },
  "s.lim": { key: "actor.user.name", value: "s.lim", tier: 3, privileged: false, role: "intern" },
};

export function entityFor(value: string): EntityContext {
  return ENTITY_CONTEXTS[value] ?? { key: "actor.user.name", value, tier: 3, privileged: false };
}
