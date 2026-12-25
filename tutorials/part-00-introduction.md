# Part 0 — Introduction: Outcomes, Audience, Architecture, Roadmap & Workspace

> **Status: Completed — the TriadLab reference application and its test suite ship in `app/`. | Active: you, reading this. | Next: [Part 1 — Project Skeleton & the Data Contract](part-01-project-skeleton.md)**

Welcome to the build side of the **SIEM–XDR–SOAR Triad Masterclass**. This nine-part tutorial series constructs **TriadLab** — a fully client-side SOC decision-fabric simulator — from an empty folder to a deployed artifact embedded in the learning portal on GitHub Pages. Every line of code shown here exists in the repository's `app/` directory, every claim is verified by its test suite (`npm test`, 27 tests), and every part maps 1:1 to a module of the Main Book and a lab of the Companion Workbook.

## What You Will Build

TriadLab is small enough to read in an afternoon and deep enough to teach every plane of the masterclass architecture:

```text
┌─────────────────────────────────────────────────────────────────────┐
│                        KNOWLEDGE & GOVERNANCE                       │
│   rules catalog • playbooks • policy-as-code • entity context       │
└───────────────┬─────────────────────────────────────────────────────┘
                │
┌───────────────▼──────────┐   ┌──────────────┐   ┌─────────────────┐
│ TELEMETRY (simulator)    │──▶│ DATA PLANE   │──▶│ DETECTION PLANE │
│ raw vendor events, faults│   │ OCSF-flavored│   │ Sigma-flavored  │
│ (schema drift, floods…)  │   │ normalize.ts │   │ rules.ts+detect │
└──────────────────────────┘   └──────────────┘   └────────┬────────┘
                                                           │ findings
                                                ┌──────────▼─────────┐
                                                │ XDR: correlate.ts  │
                                                │ incidents + risk   │
                                                └──────────┬─────────┘
                                                           │ cases
                              ┌────────────────┐   ┌───────▼──────────┐
                              │ CONTROL PLANE  │◀──│ SOAR: playbook + │
                              │ (observed state)│   │ policy.ts        │
                              └────────────────┘   └──────────────────┘
```

By the end you will be able to:

- **Model** a security data contract with OCSF-flavored classes and raw-preservation (Part 2 → Module 3).
- **Compile and test** Sigma-style detection rules, including shadow/canary/production staging (Part 3 → Module 5).
- **Correlate** findings into entity-centric incidents with decayed, deduplicated risk scoring (Part 4 → Module 7).
- **Manage cases** with timelines, evidence hash chains, and integrity verification (Part 5 → Module 8).
- **Run playbooks** as explicit state machines with approval gates, idempotency ledgers, and observed-state verification (Part 6 → Modules 9–10).
- **Instrument metrics** (MTTD, MTTR, efficacy) and reproduce every named Pitfall Trap from the book as a runnable fault (Part 7 → Modules 11–12).
- **Deploy** the whole thing to GitHub Pages, embedded in the learning portal (Part 8 → the repository's `website/`).

## Audience & Prerequisites

You are comfortable with: TypeScript syntax (interfaces, generics basics), `npm` on the command line, reading YAML and JSON, and the security concepts of the Main Book's Modules 1–3 (events, sources, the triad). You do **not** need: prior SIEM/SOAR product experience, backend infrastructure, Docker, or any paid service — TriadLab is deliberately 100% client-side so every reader can reproduce everything offline.

## The Stack (and Why It Is This)

| Layer | Choice | Reason |
| --- | --- | --- |
| Language | TypeScript 5.x (strict) | The data contract *is* the teaching artifact; strict types make contract violations compile errors |
| Runtime | Node.js 22 LTS | Current LTS; everything also runs in a browser |
| Build | Vite 6 | Zero-config dev server + optimized static bundle with relative paths |
| Tests | Vitest 3 | One runner for the regression corpus; `npm test` is the gate |
| UI | React 19 (no UI framework in the app) | TriadLab's UI is a console; the *portal* carries the design system |
| Persistence | `localStorage` (sandbox) | The deployed app must be 100% interactive on static hosting |

## The Engineering Discipline Used Throughout

Every part follows the same four-beat rhythm — **The Target → The Concept → The Implementation → The Verification** — and every part ends with its tests green. When a design decision could be made several ways, we state the options and the trade-off, then choose with a reason you can argue with. That mirrors the masterclass principle: *detections and playbooks are software* — authored, reviewed, tested, deployed, monitored, retired.

## Workspace Setup (10 minutes)

1. Install Node.js 22 LTS (check `node --version`).
2. Clone or download the masterclass repository; everything happens in `app/`.
3. Install and verify:

```bash
cd app
npm install        # installs react, vite, typescript, vitest
npm test           # 27 passed — the engine's regression corpus
npm run dev        # opens http://localhost:5173
```

4. Sanity-check the build: `npm run build` produces `dist/` (~85 KB gzipped) — the artifact Part 8 embeds into the portal.

**Repository layout for this series:**

```text
app/
├── index.html                  # dev + build entry
├── package.json                # scripts: dev, build, test
├── vite.config.ts              # base: "./" (portable embedding)
└── src/
    ├── engine/                 # the decision fabric, pure TypeScript
    │   ├── types.ts            # Part 1 — the data contract
    │   ├── normalize.ts        # Part 2 — OCSF-flavored normalization
    │   ├── rules.ts            # Part 3 — YAML subset + rule compiler
    │   ├── detect.ts           # Part 3/4 — detections, correlation, risk
    │   ├── policy.ts           # Part 6 — policy-as-code
    │   ├── playbook.ts         # Part 6 — the state-machine runner
    │   ├── simulator.ts        # Part 7 — scenarios & faults
    │   ├── index.ts            # Part 7 — pipeline assembly, cases, metrics
    │   ├── defaults.ts         # bundled playbooks, policy, entities
    │   ├── bundledRules.ts     # the detection catalog (YAML strings)
    │   └── engine.test.ts      # the regression corpus (27 tests)
    ├── ui/                     # React console (App, store, css)
    └── main.tsx
```

## A Note on Safety and Scope

Everything in TriadLab is synthetic: the "attacks" are generated JSON objects with fictional IPs (203.0.113.x / 198.51.100.x — documentation ranges), the response actions mutate simulator state only, and the metrics are labeled `illustrative` in the type system. Nothing here touches a real endpoint, identity provider, or firewall. The security you should think about is *architectural*: the trust boundaries, failure modes, and safety budgets that Modules 9–11 teach.
