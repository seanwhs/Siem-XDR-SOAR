# Part 3 — The Detection Engine: Sigma in the Browser

> **Status: Completed — see `app/src/engine/rules.ts` and the catalog in `app/src/engine/bundledRules.ts`. | Active: reading. | Next: [Part 4 — Correlation & Entity Risk](part-04-correlation-entity-risk.md)**

**The Target:** `parseRuleYaml(text)` → a validated `SigmaRule`, and `compileRule(rule)` → a `CompiledRule` whose `evaluate(evt)` runs in microseconds over the event stream. Eight bundled rules ship with the app, from `auth-unusual-geo` (production) to `cloud-secret-read` (shadow).

**The Concept:** Module 5's argument — detections are software — has a concrete compiler-shaped meaning here. Sigma separates **threat logic** (the YAML the analyst writes) from **execution** (the predicate the engine runs). Our subset supports the parts that teach the most per line of code: named `detection.selection` with field modifiers (`|contains`, `|startswith`, `|endswith`, `|re`), the `condition` grammar (`selection`, `sel1 and not sel2`, `1 of sel*`), ATT&CK tags, and the `falsepositives`/`level` metadata that response guidance consumes.

**The Implementation (1) — the YAML subset parser.** Real Sigma YAML is a full spec; TriadLab needs exactly enough to teach rule anatomy, so we implement a ~70-line indentation parser (mappings, sequences, scalars) that accepts any consistent deeper indent — because real rules use 2- and 4-space sequence indents, and a parser that rejects the community's formatting would be a lesson in frustration:

```typescript
if (rest === "") {
  if (pos < lines.length && lines[pos].trim().startsWith("- ") && lines[pos].length - lines[pos].trimStart().length > indent) {
    const itemIndent = lines[pos].length - lines[pos].trimStart().length;
    const items: string[] = [];
    while (pos < lines.length) { /* collect items at that indent */ }
    map[key] = items;
  } else if (/* deeper indent */) {
    map[key] = parseBlock(/* the new indent */);
  } else {
    map[key] = "";
  }
}
```

**The Implementation (2) — the compiler.** Each selection entry compiles to a predicate; `evaluate` AND-s them (the `selection` condition), or applies the negation/count grammars:

```typescript
function compileCondition(value: string | string[] | number, path: string): Predicate {
  const [rawPath, ...modifiers] = path.split("|");
  const mod = new Set(modifiers);
  return (evt: NormalizedEvent) => {
    const actual = getPath(evt, rawPath);
    if (actual === undefined) return false;           // missing field never matches
    const actualStr = String(actual);
    const expected = Array.isArray(value) ? value.map(String) : [String(value)];
    for (const exp of expected) {
      if (mod.has("re") ? new RegExp(exp, "i").test(actualStr) : null) return true;
      if (mod.has("contains") && actualStr.toLowerCase().includes(exp.toLowerCase())) return true;
      if (mod.has("startswith") && actualStr.toLowerCase().startsWith(exp.toLowerCase())) return true;
      if (mod.has("endswith") && actualStr.toLowerCase().endsWith(exp.toLowerCase())) return true;
      if (mod.size === 0 && actualStr === exp) return true;
    }
    return false;
  };
}
```

Two teaching decisions hide in those lines. **Missing fields never match** — `undefined` returns false, which is why the casing-drift trap makes rules go *quiet* rather than throw. **Contains is case-insensitive** by design: the Module 5 Trap Lab's corrective derivation is that case-sensitive matching is a deployment hazard, and the engine enforces the safer semantics while the tests document exactly what survives casing drift.

**The Implementation (3) — the bundled catalog.** Rules are YAML *strings* compiled at runtime, which is what makes the Rule Editor (UI, Part 7) able to accept new rules without a build step. An authentic-looking rule from the catalog:

```yaml
title: Volume Shadow Copy Deletion
id: 4a1f2b3c-0005-4a05-9a05-triadlab005
status: stable
tags:
    - attack.t1490
logsource:
    category: process_creation
    product: edr-y
    class_uid: 1007
detection:
    selection:
        command.line|startswith: 'cmd.exe /c vssadmin'
        command.line|contains: 'delete shadows'
    condition: selection
falsepositives:
    - Storage maintenance scripts
level: critical
stage: production
response: Immediate isolation candidate (Class-C); check file modification rates; open campaign correlation.
```

The two selection keys have different modifiers (`|startswith` and `|contains`) because a flat selection is a map — duplicate keys would silently overwrite each other, a subtlety the regression corpus guards by parsing every bundled rule on each test run. The `stage: production` field is the promotion path that shadow/canary dashboards read.

**The Verification** — the regression corpus in action:

```typescript
it("boundary: admin workstation encoded command still matches the same rule (casing trap documented)", () => {
  const compiled = compileRule(RULE_ENCODED_PS);
  const evt = normalizeEvent(rawProc({ CommandLine: "POWERSHELL.EXE -ENC SQBFAFg=", User: "admin" }), edr);
  expect(compiled.evaluate(evt)).toBe(true);   // |re is case-insensitive; |contains lowercases both sides
});

it("rejects rules missing a condition", () => {
  expect(() => parseRuleYaml("title: Broken\nstatus: test")).toThrow(/condition/);
});
```

Also green in the corpus: parsing **all eight bundled rules** without error — a CI-shaped tripwire against catalog rot.
