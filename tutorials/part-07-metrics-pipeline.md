# Part 7 — Metrics, Source Health, and the Full Pipeline

> **Status: Completed — see `runPipeline`, `computeSourceHealth`, `applySourceQuotas`, `computeMetrics` in `app/src/engine/index.ts`; scenarios in `simulator.ts`; the UI in `src/ui/`. | Active: reading. | Next: [Part 8 — Build, Embed & Deploy](part-08-build-embed-deploy.md)**

**The Target:** One function — `runPipeline(raw, rules)` — that assembles the whole decision fabric from raw telemetry to correlated incidents, plus the measurement system: source-health SLOs, quota defenses, and MTTD/MTTR/efficacy metrics. Then the React console that makes it all visible.

**The Concept:** Module 12's scorecard is only as honest as its inputs, so metrics are computed from pipeline artifacts (incident lags, case outcomes), never hand-entered. Module 11's resilience story becomes two functions: `computeSourceHealth` (gaps and completeness per source) and `applySourceQuotas` (tiered lanes — Tier-1 sources get a quota 20× wider than the rest).

**The Implementation (1) — pipeline assembly:**

```typescript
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
```

**The Implementation (2) — telemetry health.** The gap detector walks each source's event timestamps inside the window and measures the longest silence — the collector-outage fault surfaces as `status: "down"` with `longestGapMin ≥ 100`, exactly the Module 2 SLO violation:

```typescript
const times = events.map((e) => e.time).filter((t) => t >= windowStart && t <= windowEnd).sort((a, b) => a - b);
let prev = windowStart;
for (const t of times) {
  longestGapMin = Math.max(longestGapMin, (t - prev) / 60_000);
  prev = t;
}
```

**The Implementation (3) — tiered quota lanes.** `applySourceQuotas` groups events per source, computes events-per-minute over the *actual data span* (a subtle but real bug class: dividing a 8-hour day by 24 hours hides floods), quarantines anything over quota, and gives Tier-1 sources a wide lane:

```typescript
const tier1 = SOURCES.find((s) => s.id === product)?.tier === 1;
const effectiveQuota = tier1 ? Math.max(quotaPerMinute * 20, 2000) : quotaPerMinute;
```

**The Implementation (4) — metrics from artifacts:**

```typescript
export function computeMetrics(inputs: MetricInputs): SimMetrics {
  const mean = (xs: number[]) => (xs.length === 0 ? 0 : Math.round(xs.reduce((a, b) => a + b, 0) / xs.length / 60_000));
  return {
    mttdMin: mean(inputs.detectionLagsMs),
    mttaMin: mean(inputs.acknowledgeLagsMs),
    mttrMin: mean(inputs.respondLagsMs),
    detectionEfficacy: inputs.totalDetectionCases === 0 ? 0 : inputs.confirmedTruePositives / inputs.totalDetectionCases,
    falsePositiveRate: ...,
    automationSuccessRate: ...,
    containmentTimeMin: mean(inputs.respondLagsMs),
    illustrative: true,   // in the type system, not a footnote
  };
}
```

**The UI** (`src/ui/App.tsx` + `store.ts`) is a six-page console: Dashboard (scenario runner, defense toggles, health table, stat grid), Event Explorer (filterable normalized stream with data-quality pills), Detection Catalog, Correlations (with per-severity playbook mapping), Case Docket, and Playbooks & Policy. State persists to `localStorage`; the portal resets the sandbox via `window.postMessage("triadlab:reset")` — the integration seam Part 8 uses.

**The Verification** — the fault scenarios as tests:

```typescript
it("flags the collector outage via source health", () => { /* idp-x: status down, gap ≥ 100 min */ });
it("quarantines the flood while preserving tier-1 telemetry", () => {
  const { kept, verdicts } = applySourceQuotas(day1, spanMs, 30);
  expect(verdicts.find((v) => v.sourceId === "netflow")!.quarantined).toBe(true);
  expect(verdicts.find((v) => v.sourceId === "idp-x")!.quarantined).toBe(false);
});
it("computes metrics in minutes and rates", () => {
  const m = computeMetrics({ detectionLagsMs: [4 * 60_000, 6 * 60_000], ... });
  expect(m.mttdMin).toBe(5);
});
```

All 27 tests green — every Trap Lab from the book now has a failing-without-fix test watching it.
