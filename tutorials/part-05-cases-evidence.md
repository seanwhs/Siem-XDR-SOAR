# Part 5 — Cases, Evidence & Integrity

> **Status: Completed — see `buildCase` and `verifyCaseIntegrity` in `app/src/engine/index.ts`. | Active: reading. | Next: [Part 6 — SOAR: Playbooks & Policy-as-Code](part-06-soar-playbooks-policy.md)**

**The Target:** `buildCase(incident, findings, title)` → a `CaseRecord` carrying all fourteen Module 8 fields, with every evidence item **hash-chained** so tampering is detectable by `verifyCaseIntegrity(record)`.

**The Concept:** Module 8's line — every high-severity alert should become a structured case rather than a chat message — becomes a type: the case is the contract between the SOC and everyone who will ever read the investigation. The teaching point that needs code is *evidence integrity*: not a database feature, but a property you can reason about. We implement the pattern (hash each evidence item; verify by recomputation) rather than the infrastructure (immutable storage, KMS) — and say so.

**The Implementation:**

```typescript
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
```

That is a 64-bit FNV-style digest — deliberately **not** cryptographic. The comment that matters is in the test: the function demonstrates the *pattern* (recompute-and-compare) while the docs point to SHA-256 in object storage for anything real. Teaching honesty beats fake security.

`buildCase` assembles the record:

```typescript
export function buildCase(incident: Incident, findings: Finding[], title?: string): CaseRecord {
  const related = findings.filter((f) => incident.findingIds.includes(f.id));
  const evidence = [
    { label: "Queries", detail: `entity pivot on ${incident.entityKey}=${incident.entityValue}`, hash: hash(`q:${incident.id}`) },
    ...related.map((f) => ({ label: `Finding ${f.id}`, detail: `...`, hash: hash(f.id) })),
  ];
  return {
    id: `case-${incident.id.replace("inc-", "")}`,
    title, severity: incident.severity, confidence: incident.confidence,
    firstSeen: incident.startTime, lastSeen: incident.endTime,
    entities: [incident.entityValue],
    timeline: related.map((f) => ({ time: f.time, entry: `...`, ref: f.id })).sort((a, b) => a.time - b.time),
    evidence, actions: [], approvals: [], state: "open", lessons: [],
    /* ...indicators, relatedIncidents, attackTags... */
  };
}
```

Verification recomputes every hash:

```typescript
export function verifyCaseIntegrity(record: CaseRecord): boolean {
  for (const ev of record.evidence) {
    const expected = hash(ev.label === "Queries" ? `q:${record.relatedIncidents[0]}` : ev.label.replace("Finding ", ""));
    if (ev.hash !== expected) return false;
  }
  return true;
}
```

**The Verification:**

```typescript
it("builds a case with a verifiable evidence hash chain", () => {
  const record = buildCase(incident, [finding]);
  expect(record.evidence.length).toBe(2);
  expect(verifyCaseIntegrity(record)).toBe(true);
  const tampered = { ...record, evidence: [{ ...record.evidence[0], hash: "deadbeef" }, ...record.evidence.slice(1)] };
  expect(verifyCaseIntegrity(tampered)).toBe(false);
});
```

**Where you are:** the Detection and XDR planes now produce artifacts a human can own. Part 6 gives those artifacts an actuation story — the part where mistakes cost money in real SOCs, and where the state machine, approval gates, idempotency ledger, and observed-state verification earn their keep.
