# Part 4 — Cross-Domain Correlation & Entity Risk (the XDR Plane)

> **Status: Completed — see `app/src/engine/detect.ts` (`runDetections`, `correlateFindings`, `computeEntityRisk`). | Active: reading. | Next: [Part 5 — Cases, Evidence & Integrity](part-05-cases-evidence.md)**

**The Target:** Three functions that turn rule firings into a narrative: `runDetections` (respecting shadow/canary/production stages), `correlateFindings` (same entity + same window = one incident), and `computeEntityRisk` (decayed, deduplicated, explainable scores).

**The Concept:** Module 7's weak-signals-to-narrative argument. Individually, "login from 203.0.113.x" and "MFA method changed" are both survivable events; as one incident on one entity, they are an account takeover. The engine encodes the two rules that make entity risk trustworthy: **grouping is not deletion** (constituents keep their evidence) and **one incident contributes once** (the double-counting fix).

**The Implementation (1) — staged detection.** `runDetections` walks events × rules, but only rules whose `stage !== "retired"` participate, and every finding is attributed to its stage:

```typescript
const finding: Finding = {
  id: `f-${fid.toString(16).padStart(5, "0")}`,
  ruleId: rule.rule.id,
  severity: rule.rule.level,
  confidence: rule.rule.status === "stable" ? 0.85 : 0.7,   // status feeds confidence
  time: evt.time,                                            // event time, always
  eventUids: [evt.metadata.uid],
  entityKey: entityPath, entityValue,
  matched: `${rule.rule.title} @ ${evt.class_name}`,
};
```

`stageCounters` gives the UI its shadow-mode dashboard: a shadow rule's would-be firings are counted and displayed, never alerted — the promotion path from Module 5 implemented as data flow.

**The Implementation (2) — correlation.** Findings sort by time, group by entity key, and cluster within `windowMs`; clusters smaller than `minFindings` are discarded as noise:

```typescript
for (const f of group) {
  if (cluster.length > 0 && f.time - cluster[cluster.length - 1].time > windowMs) flush();
  cluster.push(f);
}
```

Incident severity is the max of constituents; confidence is the mean, capped at 0.99 — deliberately simple, deliberately explainable.

**The Implementation (3) — risk with decay and dedupe:**

```typescript
export function computeEntityRisk(incidents, entityValue, ctx, opts) {
  for (const inc of relevant) {
    if (opts.dedupeCorrelated && seenNames.has(inc.name)) continue; // one contribution per incident
    const weight = SEVERITY_ORDER[inc.severity] * 0.25;
    const age = Math.max(0, opts.now - inc.endTime);
    const decay = Math.pow(0.5, age / opts.halfLifeMs);            // half-life decay
    const decayed = weight * inc.confidence * decay * 100;
    weightedSum += decayed;
  }
  const contextMultiplier = tierMultiplier * privilegeMultiplier;   // 1.2×1.15 for tier-1 privileged
  return { score: Math.min(100, Math.round(weightedSum * contextMultiplier)), contributions, contextMultiplier };
}
```

The `dedupeCorrelated` flag exists **for teaching**: set it false and the double-counting Trap Lab reproduces itself in the Correlations view — the same attack counted once per constituent alert.

**The Verification:**

```typescript
it("correlates same-entity findings inside the window into one incident", () => {
  const incidents = correlateFindings(findings, 10 * 60_000, 2, "cluster");
  expect(incidents).toHaveLength(1);
  expect(incidents[0].findingIds).toHaveLength(2);
  expect(incidents[0].severity).toBe("high");
});

it("computes decayed, deduplicated risk (the double-count trap)", () => {
  const incidents = correlateFindings(findings, 30_000, 1, "cluster");  // two same-named incidents
  const naive = computeEntityRisk(incidents, "j.tan", ctx, { halfLifeMs: 30 * 60_000, now, dedupeCorrelated: false });
  const deduped = computeEntityRisk(incidents, "j.tan", ctx, { halfLifeMs: 30 * 60_000, now, dedupeCorrelated: true });
  expect(naive.score).toBeGreaterThan(deduped.score);
});
```

And the end-to-end proof: the `ato-chain` scenario produces findings for `j.tan`, correlated into at least one incident — the weak signals became a narrative, in code, in ~200 lines.
