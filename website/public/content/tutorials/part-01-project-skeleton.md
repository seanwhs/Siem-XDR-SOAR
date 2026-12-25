# Part 1 — Project Skeleton & the Data Contract

> **Status: Completed — see `app/src/engine/types.ts`, `app/tsconfig.json`, `app/package.json`. | Active: reading. | Next: [Part 2 — Telemetry & Normalization](part-02-telemetry-normalization.md)**

**The Target:** A strict-mode TypeScript project with Vitest wired up, and — more importantly — a **data contract**: the type definitions every later part compiles against. Getting this file right is what makes Modules 3, 5, 7, 9, and 10 teachable in code rather than in diagrams.

**The Concept:** In a real SOC the data contract lives in a schema registry and breaks builds when violated. In TriadLab the contract *is* `types.ts`: raw vendor events enter ugly and normalized events leave clean, with the raw payload carried along (Module 3's raw-plus-normalized pattern). Two design rules shape every interface: (1) **event time is not processing time** — both timestamps exist and are distinct; (2) **evidence survives normalization** — every normalized event keeps its `raw` source.

**The Implementation:**

```bash
mkdir triadlab && cd triadlab
npm init -y
npm install react react-dom
npm install -D typescript vite @vitejs/plugin-react vitest @types/react @types/react-dom
```

`tsconfig.json` — strict mode is non-negotiable; the whole tutorial relies on the compiler catching contract violations:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "jsx": "react-jsx",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "types": ["vite/client"],
    "noEmit": true
  },
  "include": ["src"]
}
```

The core contract (excerpt from `app/src/engine/types.ts` — the full file defines ~20 types; these are the foundational four):

```typescript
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
  /** 3 = IAM activities, 3002 = Authentication; 1 = System, 1007 = Process Activity; 4 = Network, 4001 */
  category_uid: number;
  class_uid: number;
  class_name: string;
  activity_id: number;
  severity_id: number; // 0 info .. 5 critical (OCSF)
  status_id: number;
  time: number;
  /** processing time — kept separately to teach event-time vs processing-time */
  observed_at: number;
  actor: { user?: { name: string; uid?: string; domain?: string; roles?: string[] }; service?: { name: string } };
  src_endpoint?: { ip?: string; port?: number; name?: string; asn?: string };
  dst_endpoint?: { ip?: string; port?: number; name?: string };
  command?: { line?: string };
  /** signal attributes that have no canonical OCSF slot but feed detections */
  attributes?: Record<string, string>;
  dataquality?: DataQualityNote[];
  raw: RawEvent;
}
```

The `DataQualityNote` type is where Module 3's schema-drift defense begins — a normalized event can *carry its own complaints*:

```typescript
export interface DataQualityNote {
  code: "missing-required-field" | "clock-skew" | "parse-collision" | "value-shape-change";
  field?: string;
  detail: string;
}
```

**Design trade-offs worth stating.** We model `attributes?: Record<string, string>` instead of inventing OCSF extensions for every vendor signal (MFA changes, dormant flags): OCSF does define richer structures, but for teaching, a flat sidecar keeps the parser readable while the lesson — *detections match on stable semantics* — stays intact. We also keep `severity_id` numeric (OCSF-style) while rules carry human `Severity` labels; the mapping lives in one function (`severityFromFields`), so changing the scale touches one file.

**The Verification:** the project compiles and the runner works, even before real tests exist:

```bash
npx tsc -b --noEmit   # no output, exit 0
npx vitest run        # "no test files found" is acceptable at this point;
                      # Part 3 adds the first rule tests
```

**Where you are:** the skeleton runs and the contract exists. Part 2 makes the contract *earn its keep* by normalizing hostile vendor input against it.
