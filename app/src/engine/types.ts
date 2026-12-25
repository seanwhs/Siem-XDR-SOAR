/**
 * TriadLab core types — the data contracts the whole simulator is built on.
 * OCSF-flavored: classes and categories mirror the Open Cybersecurity Schema
 * Framework naming so the teaching transfers to the real standard.
 */

export type Severity = "low" | "medium" | "high" | "critical";
export type Confidence = number; // 0..1

/** Raw vendor event — deliberately ugly, exactly as real telemetry arrives. */
export interface RawEvent {
  vendor: string;
  product: string;
  /** Milliseconds since epoch — event time, NOT processing time. */
  time: number;
  fields: Record<string, string | number | boolean>;
}

/** Normalized security event (OCSF-flavored) with the raw event preserved. */
export interface NormalizedEvent {
  metadata: { uid: string; product: string; version: string };
  /** OCSF category/class: 3 = IAM activities, 3002 = Authentication; 1 = System, 1007 = Process Activity; 4 = Network, 4001 = Connection */
  category_uid: number;
  class_uid: number;
  class_name: string;
  activity_id: number;
  severity_id: number; // 0 info .. 5 critical (OCSF)
  status_id: number; // 1 success, 2 failure unless noted
  time: number;
  /** processing time — kept separately to teach event-time vs processing-time */
  observed_at: number;
  actor: { user?: { name: string; uid?: string; domain?: string; roles?: string[] }; service?: { name: string } };
  src_endpoint?: { ip?: string; port?: number; name?: string; asn?: string };
  dst_endpoint?: { ip?: string; port?: number; name?: string };
  file?: { name?: string; hash?: string };
  command?: { line?: string };
  cloud?: { account_uid?: string; region?: string };
  /** signal attributes that have no canonical OCSF slot but feed detections */
  attributes?: Record<string, string>;
  dataquality?: DataQualityNote[];
  raw: RawEvent;
}

export interface DataQualityNote {
  code: "missing-required-field" | "clock-skew" | "parse-collision" | "value-shape-change";
  field?: string;
  detail: string;
}

export interface TelemetrySource {
  id: string;
  name: string;
  tier: 1 | 2 | 3 | 4 | 5;
  /** expected events per simulated minute */
  expectedRatePerMinute: number;
  requiredFields: string[];
}

/** Sigma-flavored detection rule (subset: selections + contains/startswith/endswith/re/eq modifiers). */
export interface SigmaRule {
  id: string;
  title: string;
  status: "test" | "stable";
  description: string;
  tags: string[]; // e.g. "attack.t1078"
  logsource: { category?: string; product?: string; class_uid?: number };
  detection: {
    selection: Record<string, string | string[] | number>;
    /** e.g. "selection", "sel1 and not sel2", "1 of sel*" */
    condition: string;
  };
  falsepositives: string[];
  level: Severity;
  /** deployment stage — Module 5 promotion path */
  stage: "shadow" | "canary" | "production" | "retired";
  owner: string;
  response: string;
  correlation?: CorrelationSpec;
}

export interface CorrelationSpec {
  /** group findings with same entity + within windowMs */
  windowMs: number;
  entityKey: string; // e.g. "actor.user.name"
  minFindings: number;
  name: string;
}

export interface Finding {
  id: string;
  ruleId: string;
  ruleTitle: string;
  severity: Severity;
  confidence: Confidence;
  time: number;
  eventUids: string[];
  entityKey?: string;
  entityValue?: string;
  matched: string;
}

export interface Incident {
  id: string;
  name: string;
  findingIds: string[];
  entityKey: string;
  entityValue: string;
  startTime: number;
  endTime: number;
  severity: Severity;
  confidence: Confidence;
  attackTags: string[];
}

export type EntityTier = 1 | 2 | 3;
export interface EntityContext {
  key: string;
  value: string;
  tier: EntityTier;
  privileged: boolean;
  role?: string;
}

export interface RiskContribution {
  label: string;
  weight: number;
  confidence: Confidence;
  decayed: number;
  note: string;
}

export interface EntityRisk {
  entityKey: string;
  entityValue: string;
  score: number; // 0..100
  contributions: RiskContribution[];
  contextMultiplier: number;
  explain: string;
}

/** Action classes (Module 10) and blast-radius categories. */
export type ActionClass = "A" | "B" | "C" | "D";
export type BlastRadius = "B0" | "B1" | "B2" | "B3" | "B4";

export interface ResponseAction {
  id: string;
  name: string;
  actionClass: ActionClass;
  blastRadius: BlastRadius;
  /** true if the control plane only accepts the request (needs verification) */
  requiresVerification: boolean;
}

export type PlaybookState =
  | "DETECTED" | "ENRICHING" | "TRIAGED" | "AUTO-ACT" | "APPROVAL"
  | "EXECUTING" | "VERIFYING" | "RESOLVED" | "ESCALATED";

export interface PlaybookStep {
  state: PlaybookState;
  /** action to run when entering this state (states without actions just transition) */
  action?: ResponseAction;
  /** milliseconds (simulated) before timeout escalation */
  timeoutMs?: number;
  onTimeout?: "ESCALATED" | "AUTO-ACT";
}

export interface Playbook {
  id: string;
  name: string;
  trigger: { incidentName?: string; ruleId?: string; minSeverity?: Severity };
  steps: PlaybookStep[];
  /** max blast radius this playbook may ever reach (policy cross-check) */
  maxBlastRadius: BlastRadius;
  idempotencyKey: (caseId: string, action: ResponseAction, target: string) => string;
}

export type PolicyDecision = "allow" | "deny" | "approval";
export interface PolicyRule {
  id: string;
  actionClass: ActionClass;
  blastRadiusMax?: BlastRadius;
  minBlastRadius?: BlastRadius;
  minConfidence?: number;
  /** entity contexts this rule refuses to auto-act on */
  targetNotIn?: Array<{ tier?: EntityTier; role?: string }>;
  approval: "none" | "single-analyst" | "two-person";
  rollback: "documented" | "not-applicable";
  onDeny: "escalate" | "skip";
}

export interface DecisionRecord {
  decisionId: string;
  caseId?: string;
  actionId: string;
  target: string;
  confidence: Confidence;
  ruleId: string;
  ruleVersion: string;
  playbookVersion: string;
  result: PolicyDecision;
  controlPlaneResult: string;
  verification?: { observedState: string; converged: boolean; time: number };
  time: number;
  inputs: { riskScore?: number; entityTier?: EntityTier; privileged?: boolean };
}

export interface CaseRecord {
  id: string;
  title: string;
  severity: Severity;
  confidence: Confidence;
  firstSeen: number;
  lastSeen: number;
  entities: string[];
  indicators: string[];
  relatedIncidents: string[];
  attackTags: string[];
  timeline: Array<{ time: number; entry: string; ref?: string }>;
  evidence: Array<{ label: string; detail: string; hash: string }>;
  actions: Array<{ time: number; action: string; class: ActionClass; result: string }>;
  approvals: Array<{ time: number; approver: string; decision: string }>;
  state: "open" | "contained" | "resolved" | "escalated";
  lessons: string[];
}

export interface ActionLedgerEntry {
  key: string;
  firstExecuted: number;
  executions: number;
  lastResult: "applied" | "already-applied";
}

export interface SimMetrics {
  mttdMin: number;
  mttaMin: number;
  mttrMin: number;
  detectionEfficacy: number;
  falsePositiveRate: number;
  automationSuccessRate: number;
  containmentTimeMin: number;
  illustrative: true;
}
