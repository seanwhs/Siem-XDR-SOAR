# app/ — TriadLab, the SOC Decision Fabric Simulator

The reference application for the SIEM–XDR–SOAR Triad Masterclass: a fully client-side simulator of the five-plane architecture — telemetry → normalization → detection → correlation → governed response — with every Pitfall Trap from the book runnable as a fault scenario.

```bash
npm ci
npm test        # 27 tests — the regression corpus
npm run dev     # local console at http://localhost:5173
npm run build   # portable bundle (base: "./") in dist/
```

## Architecture

```
src/engine/            pure TypeScript, no DOM dependencies
├── types.ts            the data contract (RawEvent, NormalizedEvent, rules,
│                       findings, incidents, playbooks, policy, cases…)
├── normalize.ts        OCSF-flavored normalization + data-quality notes
├── rules.ts            YAML-subset parser + Sigma-flavored rule compiler
├── detect.ts           staged detections, correlation, entity risk scoring
├── policy.ts           policy-as-code evaluation + decision provenance
├── playbook.ts         state-machine runner: approvals, idempotency ledger,
│                       observed-state verification, escalation
├── simulator.ts        deterministic scenario generator + faults
│                       (schema-drift, casing-drift, collector-outage,
│                        alert-flood, false-success, soar-outage)
├── index.ts            pipeline assembly, source health, quotas, cases,
│                       evidence hash chain, metrics
├── defaults.ts         bundled playbooks, response policy, entity contexts
├── bundledRules.ts     the 8-rule detection catalog (Sigma-style YAML)
└── engine.test.ts      the regression corpus (27 tests)

src/ui/                React console (dashboard, events, rules,
                       correlations, cases, playbooks & policy)
```

## Scenarios (Dashboard → Run)

`benign-day` · `leaked-key` · `ato-chain` · `obfuscated-ps` · `ransomware-campaign` · `cloud-key-creation` · and the faults: `schema-drift` · `casing-drift` · `collector-outage` · `alert-flood` · `double-count`.

Defense toggles reproduce the book's traps: **Quotas & tiered lanes** (Module 11), **Dedupe correlated risk** (Module 7), **Verify observed state** (Module 10 — off = the 202 trap), **Idempotency ledger** (Module 9).

## Embedding

`vite.config.ts` sets `base: "./"` so the built bundle works from any subpath — the portal embeds it from `website/public/app/` in a sandboxed iframe and can reset sandbox state via `window.postMessage("triadlab:reset", "*")`.

MIT licensed. All telemetry is synthetic; the metrics carry `illustrative: true` in the type system.
