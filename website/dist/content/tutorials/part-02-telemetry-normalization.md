# Part 2 — Telemetry & Normalization (the Data Plane)

> **Status: Completed — see `app/src/engine/normalize.ts` and `app/src/engine/simulator.ts`. | Active: reading. | Next: [Part 3 — The Detection Engine](part-03-detection-engine.md)**

**The Target:** Two functions — `normalizeEvent(raw, source)` that maps vendor dialects onto the contract while preserving raw evidence and emitting data-quality notes, and `generateScenario(scenario)` that produces realistic raw telemetry including *faults* (schema drift, casing drift, collector outage, floods). Together they are the Telemetry + Data planes from the architecture diagram.

**The Concept:** Module 2 says collection is a security control with SLOs; Module 3 says normalization must *add* semantics without *destroying* evidence. The engine expresses both: every normalized event carries `dataquality` notes computed **per event** (not per batch), because the Trap Lab taught us that parser success is meaningless when required fields silently vanish.

**The Implementation (1) — normalization against the source contract:**

```typescript
export function normalizeEvent(raw: RawEvent, source: TelemetrySource, contractVersion = "1.0.0"): NormalizedEvent {
  const dq: DataQualityNote[] = [];
  const cls = classifyEvent(raw);
  const aliases =
    cls.class_uid === 3002 || cls.class_uid === 3005 ? AUTH_FIELDS : cls.class_uid === 1007 ? PROCESS_FIELDS : cls.class_uid === 4001 ? NETWORK_FIELDS : [];

  // ... build evt with metadata/uid, class ids, severity/status mapping,
  //     time (event time) and observed_at (processing time) ...

  for (const [path, aliasList] of aliases) {
    const value = pickField(raw.fields, aliasList);
    if (value === undefined) continue;
    setPath(evt as unknown as Record<string, unknown>, path, value);
  }

  // required-field completeness check — the defense that catches drift quietly
  for (const required of source.requiredFields) {
    const value = getPath(evt, required);
    if (value === undefined || value === "") {
      dq.push({ code: "missing-required-field", field: required, detail: `source ${source.id}: required field absent in vendor event` });
    }
  }

  // clock-skew guard: vendor timestamps far from our simulated now
  const vendorTime = Number(raw.fields.EventTime ?? raw.time);
  if (Math.abs(vendorTime - raw.time) > 30_000) {
    dq.push({ code: "clock-skew", detail: `vendor timestamp differs by ...` });
  }

  return evt;
}
```

The alias tables are the normalization layer in miniature — vendor spellings (`SrcAddr`, `SourceAddress`, `ClientIP`) collapse into `src_endpoint.ip`. Note what is deliberately **missing**: `sourceAddress` (lowercase s) is *not* an alias. That absence is the schema-drift trap — when the simulator's `idp-x` "upgrades" and renames `SrcAddr` → `sourceAddress`, the parser still succeeds, no error is thrown, and only the completeness SLO notices.

Classification maps products/fields to OCSF classes (`classifyEvent`): identity products → `3002 Authentication` or `3005 Cloud API Activity`; command-line fields → `1007 Process Activity`; port fields → `4001 Network Connection`. Vendor signal fields that have no canonical slot (`MFAMethodChanged`, `DormantAccount`, cloud `Action`, DNS `Domain`) are copied verbatim into `attributes` — stable names detections can match without inventing fake OCSF semantics.

**The Implementation (2) — the scenario simulator.** Each `RawEvent` is generated from a seeded PRNG (`resetSimulatorSeed(42 + scenario.id.length)`) so runs are **deterministic**: same scenario, same events, same findings, same failing test — reproducibility is what turns a demo into a teaching instrument. Four source dialects exist (`idp-x`, `edr-y`, `netflow`, `cloud-iam`) with tier ratings from `SOURCES`, and six fault transformations run in place:

```typescript
if (fault.id === "schema-drift") {
  for (const e of events) {
    if (e.time >= dayStart && e.time < dayEnd && e.product === "idp-x" && "SrcAddr" in e.fields) {
      e.fields.sourceAddress = e.fields.SrcAddr;
      delete e.fields.SrcAddr;
    }
  }
}
```

The other faults: `casing-drift` (upper-cases command lines — kills case-sensitive rules), `collector-outage` (deletes two hours of identity events), `alert-flood` (sustained noise at ~60 events/min), plus `false-success` and `soar-outage` which are modeled at the control-plane layer in Part 6.

**The Verification** (from `engine.test.ts`):

```typescript
it("maps vendor SrcAddr to src_endpoint.ip and preserves the raw event", () => {
  const evt = normalizeEvent(rawAuth({ EventType: "auth.login", User: "j.tan", SrcAddr: "203.0.113.77", Result: "SUCCESS" }), idp);
  expect(getPath(evt, "src_endpoint.ip")).toBe("203.0.113.77");
  expect(evt.raw.fields.SrcAddr).toBe("203.0.113.77");   // evidence preserved
});

it("emits a data-quality note for missing required fields (schema-drift defense)", () => {
  const evt = normalizeEvent(rawAuth({ EventType: "auth.login", User: "j.tan", sourceAddress: "203.0.113.77" }), idp);
  expect(evt.dataquality?.some((d) => d.code === "missing-required-field" && d.field === "src_endpoint.ip")).toBe(true);
});
```

Run `npm test` — both green. You now have a data plane that fails *loudly in the right place* instead of silently in the wrong one.
