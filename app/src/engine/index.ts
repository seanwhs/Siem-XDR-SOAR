/**
 * metrics.ts + cases.ts + dataquality.ts rolled into one orchestration module:
 * TriadLab pipeline assembly and the Module 12 measurement system.
 */
import { compileRule, parseRuleYaml, type CompiledRule } from "./rules";
import { runDetections, correlateFindings, computeEntityRisk } from "./detect";
import { normalizeEvent } from "./normalize";
import type { CaseRecord, Finding, Incident, NormalizedEvent, RawEvent, SimMetrics, TelemetrySource } from "./types";
import { SOURCES } from "./simulator";

// ── Pipeline assembly ───────────────────────────────────────────────────────

export interface PipelineOutput {
  normalized: NormalizedEvent[];
  findings: Finding[];
  incidents: Incident[];
  stageCounters: Record<string, Record<string, number>>;
  droppedByFault: { sourceId: string; minutes: number }[];
}

export function runPipeline(raw: RawEvent[], rules: CompiledRule[], correlationWindowMs = 10 * 60_000): PipelineOutput {
  const sourceById = new Map(SOURCES.map((s) => [s.id, s]));
  const normalized: NormalizedEvent[] = [];
  for (const rawEvt of raw) {
    const source = sourceById.get(rawEvt.product) ?? SOURCES[0];
    normalized.push(normalizeEvent(rawEvt, source));
  }
  const { findings, stageCounters } = runDetections(normalized, rules);
  const incidents = correlateFindings(findings, correlationWindowMs, 2, "Multi-signal entity cluster");
  return { normalized, findings, incidents, stageCounters, droppedByFault: [] };
}

// ── Case management (Module 8) ──────────────────────────────────────────────

function hash(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  const a = (h1 ^ (h1 >>> 16)) >>> 0;
  const b = (h2 ^ (h2 >>> 16)) >>> 0;
  return `${a.toString(16).padStart(8, "0")}${b.toString(16).padStart(8, "0")}`;
}

export function buildCase(incident: Incident, findings: Finding[], title?: string): CaseRecord {
  const related = findings.filter((f) => incident.findingIds.includes(f.id));
  const evidence = [
    { label: "Queries", detail: `entity pivot on ${incident.entityKey}=${incident.entityValue}`, hash: hash(`q:${incident.id}`) },
    ...related.map((f) => ({ label: `Finding ${f.id}`, detail: `${f.ruleTitle} @ ${new Date(f.time).toISOString()} (${f.eventUids.join(",")})`, hash: hash(f.id) })),
  ];
  return {
    id: `case-${incident.id.replace("inc-", "")}`,
    title: title ?? `${incident.severity.toUpperCase()} — ${incident.name}: ${incident.entityValue}`,
    severity: incident.severity,
    confidence: incident.confidence,
    firstSeen: incident.startTime,
    lastSeen: incident.endTime,
    entities: [incident.entityValue],
    indicators: related.flatMap((f) => f.eventUids).slice(0, 8),
    relatedIncidents: [incident.id],
    attackTags: incident.attackTags,
    timeline: related
      .map((f) => ({ time: f.time, entry: `${f.ruleTitle} (confidence ${f.confidence.toFixed(2)})`, ref: f.id }))
      .sort((a, b) => a.time - b.time),
    evidence,
    actions: [],
    approvals: [],
    state: "open",
    lessons: [],
  };
}

/** Chain-of-custody check: recompute hashes and verify linkage (Module 8.2 pattern). */
export function verifyCaseIntegrity(record: CaseRecord): boolean {
  for (const ev of record.evidence) {
    const expected = hash(ev.label === "Queries" ? `q:${record.relatedIncidents[0]}` : ev.label.replace("Finding ", ""));
    if (ev.hash !== expected) return false;
  }
  return true;
}

// ── Metrics (Module 12) ─────────────────────────────────────────────────────

export interface MetricInputs {
  incidents: Incident[];
  /** milliseconds from first signal to detection (per incident) */
  detectionLagsMs: number[];
  /** milliseconds from detection to analyst acknowledgment */
  acknowledgeLagsMs: number[];
  /** milliseconds from detection to verified containment */
  respondLagsMs: number[];
  confirmedTruePositives: number;
  totalDetectionCases: number;
  automatedActions: number;
  successfulAutomatedActions: number;
}

export function computeMetrics(inputs: MetricInputs): SimMetrics {
  const mean = (xs: number[]) => (xs.length === 0 ? 0 : Math.round(xs.reduce((a, b) => a + b, 0) / xs.length / 60_000));
  return {
    mttdMin: mean(inputs.detectionLagsMs),
    mttaMin: mean(inputs.acknowledgeLagsMs),
    mttrMin: mean(inputs.respondLagsMs),
    detectionEfficacy: inputs.totalDetectionCases === 0 ? 0 : inputs.confirmedTruePositives / inputs.totalDetectionCases,
    falsePositiveRate: inputs.totalDetectionCases === 0 ? 0 : 1 - inputs.confirmedTruePositives / inputs.totalDetectionCases,
    automationSuccessRate: inputs.automatedActions === 0 ? 0 : inputs.successfulAutomatedActions / inputs.automatedActions,
    containmentTimeMin: mean(inputs.respondLagsMs),
    illustrative: true,
  };
}

// ── Data quality (Modules 2–3) ──────────────────────────────────────────────

export interface SourceHealth {
  sourceId: string;
  tier: 1 | 2 | 3 | 4 | 5;
  events: number;
  requiredFieldCompleteness: number;
  parserFailureRate: number;
  status: "healthy" | "degraded" | "down";
  /** longest gap in minutes without events (collector outage detector) */
  longestGapMin: number;
}

export function computeSourceHealth(normalized: NormalizedEvent[], windowStart: number, windowEnd: number): SourceHealth[] {
  return SOURCES.map((src) => {
    const events = normalized.filter((e) => e.metadata.product === src.id);
    const withDq = events.filter((e) => e.dataquality && e.dataquality.length > 0);
    const missingFieldEvents = events.filter((e) => e.dataquality?.some((d) => d.code === "missing-required-field"));
    const completeness = events.length === 0 ? 0 : 1 - missingFieldEvents.length / events.length;
    const parserFailures = withDq.filter((e) => e.dataquality?.some((d) => d.code === "parse-collision"));
    const parserFailureRate = events.length === 0 ? 0 : parserFailures.length / events.length;
    // longest event-free gap
    const times = events.map((e) => e.time).filter((t) => t >= windowStart && t <= windowEnd).sort((a, b) => a - b);
    let longestGapMin = 0;
    let prev = windowStart;
    for (const t of times) {
      longestGapMin = Math.max(longestGapMin, (t - prev) / 60_000);
      prev = t;
    }
    longestGapMin = Math.max(longestGapMin, (windowEnd - prev) / 60_000);
    const status: SourceHealth["status"] = longestGapMin > 60 ? "down" : completeness < 0.98 || longestGapMin > 20 ? "degraded" : "healthy";
    return { sourceId: src.id, tier: src.tier, events: events.length, requiredFieldCompleteness: Math.round(completeness * 1000) / 1000, parserFailureRate, status, longestGapMin: Math.round(longestGapMin) };
  });
}

/** Flood defense (Module 11): quarantine any source exceeding its per-minute quota. */
export interface QuotaVerdict {
  sourceId: string;
  eventsPerMinute: number;
  quotaPerMinute: number;
  quarantined: boolean;
  dropped: number;
}

export function applySourceQuotas(normalized: NormalizedEvent[], windowMs: number, quotaPerMinute: number): { kept: NormalizedEvent[]; verdicts: QuotaVerdict[] } {
  const byProduct = new Map<string, NormalizedEvent[]>();
  for (const e of normalized) {
    byProduct.set(e.metadata.product, [...(byProduct.get(e.metadata.product) ?? []), e]);
  }
  const kept: NormalizedEvent[] = [];
  const verdicts: QuotaVerdict[] = [];
  for (const [product, events] of byProduct) {
    const perMinute = events.length / Math.max(windowMs / 60_000, 1);
    const tier1 = SOURCES.find((s) => s.id === product)?.tier === 1;
    const effectiveQuota = tier1 ? Math.max(quotaPerMinute * 20, 2000) : quotaPerMinute; // tiered lanes: Tier-1 gets a wide lane
    if (perMinute > effectiveQuota) {
      const cap = Math.ceil(effectiveQuota * (windowMs / 60_000));
      const keptEvents = events.slice(0, cap);
      kept.push(...keptEvents);
      verdicts.push({ sourceId: product, eventsPerMinute: Math.round(perMinute), quotaPerMinute: effectiveQuota, quarantined: true, dropped: events.length - cap });
    } else {
      kept.push(...events);
      verdicts.push({ sourceId: product, eventsPerMinute: Math.round(perMinute), quotaPerMinute: effectiveQuota, quarantined: false, dropped: 0 });
    }
  }
  return { kept, verdicts };
}

// ── Entity risk convenience ─────────────────────────────────────────────────

export function riskFor(incidents: Incident[], entityValue: string, tier: 1 | 2 | 3, privileged: boolean, halfLifeMs: number, now: number, dedupeCorrelated: boolean) {
  return computeEntityRisk(incidents, entityValue, { tier, privileged }, { halfLifeMs, now, dedupeCorrelated });
}

export { compileRule, parseRuleYaml };
export type { CompiledRule };
