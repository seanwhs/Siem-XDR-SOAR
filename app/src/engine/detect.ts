/**
 * detect.ts — the Detection plane: run compiled rules over normalized events,
 * respecting deployment stage (shadow rules produce findings flagged as such
 * but never alert), then correlate findings into incidents (Module 7).
 */
import type { CompiledRule } from "./rules";
import type { Finding, Incident, NormalizedEvent, Severity } from "./types";
import { getPath } from "./normalize";

const SEVERITY_ORDER: Record<Severity, number> = { low: 1, medium: 2, high: 3, critical: 4 };

export interface DetectResult {
  findings: Finding[];
  /** rule -> would-be firing count, for shadow/canary dashboards */
  stageCounters: Record<string, Record<string, number>>;
}

export function runDetections(events: NormalizedEvent[], rules: CompiledRule[]): DetectResult {
  const findings: Finding[] = [];
  const stageCounters: Record<string, Record<string, number>> = {};
  let fid = 0;
  for (const rule of rules) {
    if (rule.rule.stage === "retired") continue;
    stageCounters[rule.rule.id] = {};
  }
  for (const evt of events) {
    for (const rule of rules) {
      if (!rule.appliesTo(evt)) continue;
      if (!rule.evaluate(evt)) continue;
      fid += 1;
      const entityPath = rule.rule.correlation?.entityKey ?? "actor.user.name";
      const entityValue = String(getPath(evt, entityPath) ?? "");
      const finding: Finding = {
        id: `f-${fid.toString(16).padStart(5, "0")}`,
        ruleId: rule.rule.id,
        ruleTitle: rule.rule.title,
        severity: rule.rule.level,
        confidence: rule.rule.status === "stable" ? 0.85 : 0.7,
        time: evt.time,
        eventUids: [evt.metadata.uid],
        entityKey: entityPath,
        entityValue,
        matched: `${rule.rule.title} @ ${evt.class_name}`,
      };
      findings.push(finding);
      const stage = rule.rule.stage;
      stageCounters[rule.rule.id][stage] = (stageCounters[rule.rule.id][stage] ?? 0) + 1;
    }
  }
  return { findings, stageCounters };
}

/**
 * Group findings into incidents: same entity + same window = one incident.
 * Constituents keep their evidence (Module 7: grouping is not deletion).
 */
export function correlateFindings(findings: Finding[], windowMs: number, minFindings: number, name: string): Incident[] {
  const incidents: Incident[] = [];
  const byEntity = new Map<string, Finding[]>();
  for (const f of findings) {
    if (!f.entityValue) continue;
    const key = `${f.entityKey}=${f.entityValue}`;
    byEntity.set(key, [...(byEntity.get(key) ?? []), f]);
  }
  let iid = 0;
  for (const [key, group] of byEntity) {
    group.sort((a, b) => a.time - b.time);
    let cluster: Finding[] = [];
    const flush = () => {
      if (cluster.length >= minFindings) {
        iid += 1;
        incidents.push(buildIncident(`inc-${iid}`, name, cluster, key));
      }
      cluster = [];
    };
    for (const f of group) {
      if (cluster.length > 0 && f.time - cluster[cluster.length - 1].time > windowMs) flush();
      cluster.push(f);
    }
    flush();
  }
  return incidents.sort((a, b) => a.startTime - b.startTime);
}

function buildIncident(id: string, name: string, cluster: Finding[], entityKeyFull: string): Incident {
  const [entityKey, entityValue] = entityKeyFull.split("=", 2);
  const severity = cluster.reduce<Severity>((acc, f) => (SEVERITY_ORDER[f.severity] > SEVERITY_ORDER[acc] ? f.severity : acc), "low");
  const confidence = cluster.reduce((acc, f) => acc + f.confidence, 0) / cluster.length;
  const tags = [...new Set(cluster.map((f) => f.ruleId))];
  return {
    id,
    name,
    findingIds: cluster.map((f) => f.id),
    entityKey,
    entityValue,
    startTime: cluster[0].time,
    endTime: cluster[cluster.length - 1].time,
    severity,
    confidence: Math.min(confidence, 0.99),
    attackTags: tags,
  };
}

/**
 * Entity risk score (Module 7.4): decayed, deduplicated, explainable.
 * `dedupeCorrelated=false` reproduces the double-counting trap for teaching.
 */
export function computeEntityRisk(
  incidents: Incident[],
  entityValue: string,
  ctx: { tier: 1 | 2 | 3; privileged: boolean },
  opts: { halfLifeMs: number; now: number; dedupeCorrelated: boolean },
): { score: number; contributions: Array<{ label: string; weight: number; confidence: number; decayed: number }>; contextMultiplier: number } {
  const relevant = incidents.filter((i) => i.entityValue === entityValue);
  const seenNames = new Set<string>();
  let weightedSum = 0;
  const contributions: Array<{ label: string; weight: number; confidence: number; decayed: number }> = [];
  for (const inc of relevant) {
    if (opts.dedupeCorrelated && seenNames.has(inc.name)) continue; // one contribution per incident
    seenNames.add(inc.name);
    const weight = SEVERITY_ORDER[inc.severity] * 0.25; // 0.25..1.0
    const age = Math.max(0, opts.now - inc.endTime);
    const decay = Math.pow(0.5, age / opts.halfLifeMs);
    const decayed = weight * inc.confidence * decay * 100;
    weightedSum += decayed;
    contributions.push({ label: inc.name, weight, confidence: inc.confidence, decayed: Math.round(decayed * 100) / 100 });
  }
  const tierMultiplier = ctx.tier === 1 ? 1.2 : ctx.tier === 2 ? 1.0 : 0.85;
  const privilegeMultiplier = ctx.privileged ? 1.15 : 1.0;
  const contextMultiplier = tierMultiplier * privilegeMultiplier;
  const score = Math.min(100, Math.round(weightedSum * contextMultiplier));
  return { score, contributions, contextMultiplier };
}
