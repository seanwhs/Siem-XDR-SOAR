import { useEffect, useMemo, useState } from "react";
import {
  BUNDLED_SCENARIOS,
  SOURCES,
} from "../engine/simulator";
import { BUNDLED_PLAYBOOKS } from "../engine/defaults";
import {
  bundledRules,
  clearState,
  exportStateJson,
  loadState,
  respondToIncident,
  runScenario,
  saveState,
  type TriadLabState,
} from "./store";
import type { SigmaRule } from "../engine/types";

type Page = "dashboard" | "events" | "rules" | "correlations" | "cases" | "playbooks";

const NAV: Array<{ id: Page; label: string }> = [
  { id: "dashboard", label: "Dashboard" },
  { id: "events", label: "Events" },
  { id: "rules", label: "Rules" },
  { id: "correlations", label: "Correlations" },
  { id: "cases", label: "Cases" },
  { id: "playbooks", label: "Playbooks & Policy" },
];

export default function App() {
  const [page, setPage] = useState<Page>("dashboard");
  const [state, setState] = useState<TriadLabState | null>(() => loadState());
  const [scenarioId, setScenarioId] = useState(BUNDLED_SCENARIOS[0].id);
  const [quotaEnabled, setQuotaEnabled] = useState(false);
  const [quotaPerMinute, setQuotaPerMinute] = useState(30);
  const [dedupeCorrelated, setDedupeCorrelated] = useState(true);
  const [verifyState, setVerifyState] = useState(true);
  const [idempotency, setIdempotency] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const handler = (event: MessageEvent) => {
      if (event.data === "triadlab:reset") {
        clearState();
        setState(null);
        setScenarioId(BUNDLED_SCENARIOS[0].id);
      }
    };
    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, []);

  const run = () => {
    setBusy(true);
    setTimeout(() => {
      const next = runScenario(state, { scenarioId, quotaEnabled, quotaPerMinute, dedupeCorrelated });
      const withFlags: TriadLabState = { ...next, verifyState, idempotency };
      setState(withFlags);
      saveState(withFlags);
      setBusy(false);
    }, 30);
  };

  const reset = () => {
    clearState();
    setState(null);
  };

  const exportJson = () => {
    if (!state) return;
    const blob = new Blob([exportStateJson(state)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `triadlab-state-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <span className="logo">▣</span>
          <div>
            <h1>TriadLab — SOC Decision Fabric Simulator</h1>
            <p className="sandbox-note">Running in client-side sandbox mode — deterministic sample data, no backend, no real telemetry.</p>
          </div>
        </div>
        <div className="topbar-actions">
          <button className="btn ghost" onClick={exportJson} disabled={!state}>Export JSON</button>
          <button className="btn danger" onClick={reset}>Reset sandbox</button>
        </div>
      </header>

      <nav className="nav">
        {NAV.map((n) => (
          <button key={n.id} className={page === n.id ? "navlink active" : "navlink"} onClick={() => setPage(n.id)}>
            {n.label}
          </button>
        ))}
      </nav>

      <main className="content">
        {page === "dashboard" && <Dashboard state={state} busy={busy} onRun={run} scenarioId={scenarioId} setScenarioId={setScenarioId} quotaEnabled={quotaEnabled} setQuotaEnabled={setQuotaEnabled} quotaPerMinute={quotaPerMinute} setQuotaPerMinute={setQuotaPerMinute} dedupe={dedupeCorrelated} setDedupe={setDedupeCorrelated} verifyState={verifyState} setVerifyState={setVerifyState} idempotency={idempotency} setIdempotency={setIdempotency} />}
        {page === "events" && <EventsPage state={state} />}
        {page === "rules" && <RulesPage />}
        {page === "correlations" && <CorrelationsPage state={state} onRespond={(incidentId, playbookId) => { if (state) { setState(respondToIncident(state, incidentId, playbookId)); setPage("cases"); } }} />}
        {page === "cases" && <CasesPage state={state} />}
        {page === "playbooks" && <PlaybooksPage verifyState={verifyState} idempotency={idempotency} />}
      </main>

      <footer className="footer">
        TriadLab 1.0.0 — part of the SIEM–XDR–SOAR Triad Masterclass (MIT licensed; data model OCSF-flavored). All telemetry is synthetic.
      </footer>
    </div>
  );
}

function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint: string }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <strong>{label}</strong>
        <em>{hint}</em>
      </span>
    </label>
  );
}

function Dashboard(props: {
  state: TriadLabState | null;
  busy: boolean;
  onRun: () => void;
  scenarioId: string;
  setScenarioId: (v: string) => void;
  quotaEnabled: boolean;
  setQuotaEnabled: (v: boolean) => void;
  quotaPerMinute: number;
  setQuotaPerMinute: (v: number) => void;
  dedupe: boolean;
  setDedupe: (v: boolean) => void;
  verifyState: boolean;
  setVerifyState: (v: boolean) => void;
  idempotency: boolean;
  setIdempotency: (v: boolean) => void;
}) {
  const { state } = props;
  return (
    <section className="page">
      <h2>Scenario Control</h2>
      <p className="lede">Pick a scenario or fault, then run the full pipeline: collect → normalize → detect → correlate → respond.</p>
      <div className="card row-wrap">
        <label className="field">
          <span>Scenario</span>
          <select value={props.scenarioId} onChange={(e) => props.setScenarioId(e.target.value)}>
            {BUNDLED_SCENARIOS.map((s) => (
              <option key={s.id} value={s.id}>{s.title}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Quota / min (tier-2+)</span>
          <input type="number" min={1} max={5000} value={props.quotaPerMinute} onChange={(e) => props.setQuotaPerMinute(Number(e.target.value) || 30)} />
        </label>
        <button className="btn primary" onClick={props.onRun} disabled={props.busy}>
          {props.busy ? "Running…" : "Run scenario"}
        </button>
      </div>
      <div className="card row-wrap toggles">
        <Toggle label="Quotas & tiered lanes" checked={props.quotaEnabled} onChange={props.setQuotaEnabled} hint="Quarantine flooding sources; Tier-1 gets a wide lane (Module 11)" />
        <Toggle label="Dedupe correlated risk" checked={props.dedupe} onChange={props.setDedupe} hint="Off reproduces the double-counting trap (Module 7)" />
        <Toggle label="Verify observed state" checked={props.verifyState} onChange={props.setVerifyState} hint="Off reproduces the '202 ≠ containment' trap (Module 10)" />
        <Toggle label="Idempotency ledger" checked={props.idempotency} onChange={props.setIdempotency} hint="Replays resolve as already-applied (Module 9)" />
      </div>

      {!state && <div className="card empty">No run yet. Choose a scenario and press <strong>Run scenario</strong>.</div>}

      {state && (
        <>
          <div className="statgrid">
            <div className="stat"><span className="stat-num">{state.rawCount}</span><span className="stat-label">raw events</span></div>
            <div className="stat"><span className="stat-num">{state.normalized.length}</span><span className="stat-label">normalized (in-window)</span></div>
            <div className="stat"><span className="stat-num">{state.findingsCount}</span><span className="stat-label">findings</span></div>
            <div className="stat"><span className="stat-num">{state.incidents.length}</span><span className="stat-label">incidents</span></div>
            <div className="stat"><span className="stat-num">{state.droppedTotal}</span><span className="stat-label">dropped by quota</span></div>
          </div>
          <div className="card">
            <h3>Pipeline log</h3>
            <pre className="log">{state.lastRunLog.join("\n")}</pre>
          </div>
          <div className="card">
            <h3>Telemetry health (Module 2 SLOs)</h3>
            <table className="tbl">
              <thead><tr><th>Source</th><th>Tier</th><th>Events</th><th>Completeness</th><th>Longest gap (min)</th><th>Status</th></tr></thead>
              <tbody>
                {state.health.map((h) => (
                  <tr key={h.sourceId}>
                    <td>{SOURCES.find((s) => s.id === h.sourceId)?.name ?? h.sourceId}</td>
                    <td>T{h.tier}</td>
                    <td>{h.events}</td>
                    <td>{(h.requiredFieldCompleteness * 100).toFixed(1)}%</td>
                    <td>{h.longestGapMin}</td>
                    <td><span className={`pill ${h.status}`}>{h.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

function EventsPage({ state }: { state: TriadLabState | null }) {
  const [filter, setFilter] = useState("");
  const events = useMemo(() => {
    if (!state) return [];
    const f = filter.toLowerCase();
    const filtered = f
      ? state.normalized.filter((e) => JSON.stringify({ c: e.class_name, a: e.actor, s: e.src_endpoint, d: e.dst_endpoint, q: e.attributes, m: e.dataquality }).toLowerCase().includes(f))
      : state.normalized;
    return filtered.slice(-120).reverse();
  }, [state, filter]);

  return (
    <section className="page">
      <h2>Event Explorer</h2>
      <p className="lede">Normalized events (latest 120 of the run) with raw payload preserved and data-quality notes inline.</p>
      <input className="search" placeholder="Filter: class, user, ip, data-quality…" value={filter} onChange={(e) => setFilter(e.target.value)} />
      {!state && <div className="card empty">Run a scenario first.</div>}
      {state && (
        <table className="tbl">
          <thead><tr><th>Time (sim)</th><th>Class</th><th>Actor</th><th>Source → Destination</th><th>Attributes</th><th>Data quality</th></tr></thead>
          <tbody>
            {events.map((e) => (
              <tr key={e.metadata.uid}>
                <td>{new Date(e.time).toISOString().slice(11, 19)}</td>
                <td>{e.class_name} <span className="mono dim">({e.class_uid})</span></td>
                <td>{e.actor?.user?.name ?? e.actor?.service?.name ?? "—"}</td>
                <td className="mono small">
                  {e.src_endpoint?.ip ?? e.src_endpoint?.name ?? "—"} → {e.dst_endpoint?.ip ?? e.dst_endpoint?.name ?? "—"}
                  {e.command?.line ? <div className="cmd">{e.command.line}</div> : null}
                </td>
                <td className="mono small">{e.attributes ? Object.entries(e.attributes).map(([k, v]) => `${k}=${v}`).join(" · ") || "—" : "—"}</td>
                <td>{e.dataquality?.length ? <span className="pill degraded">{e.dataquality[0].code}</span> : <span className="pill healthy">ok</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function RulesPage() {
  const rules = bundledRules();
  return (
    <section className="page">
      <h2>Detection Catalog</h2>
      <p className="lede">Sigma-flavored rules compiled at runtime. Shadow rules count would-be firings without alerting (Module 5 promotion path).</p>
      <div className="rulegrid">
        {rules.map((r) => (
          <div key={r.id} className="card rulecard">
            <div className="rulehead">
              <strong>{r.title}</strong>
              <span className={`pill ${r.stage === "production" ? "healthy" : r.stage === "canary" ? "degraded" : "shadow"}`}>{r.stage}</span>
            </div>
            <p className="small">{r.description}</p>
            <pre className="mono small yaml">{`logsource: ${r.logsource.product ?? ""} (class ${r.logsource.class_uid ?? "any"})\nlevel: ${r.level}   tags: ${r.tags.join(", ")}\ncondition: ${r.detection.condition}`}</pre>
            <p className="small dim">Response: {r.response}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function CorrelationsPage({ state, onRespond }: { state: TriadLabState | null; onRespond: (incidentId: string, playbookId: string) => void }) {
  const [selected, setSelected] = useState<string | null>(null);
  const playbookFor = (severity: string) => (severity === "critical" ? "pb-malware-contain" : severity === "high" ? "pb-cred-theft" : "pb-phish-triage");
  return (
    <section className="page">
      <h2>Correlations & Entity Risk</h2>
      <p className="lede">Findings clustered per entity (10-min window). Pick an incident and execute the mapped playbook.</p>
      {!state && <div className="card empty">Run a scenario first.</div>}
      {state && state.incidents.length === 0 && <div className="card empty">No incidents correlated for this run — try an attack scenario.</div>}
      {state && (
        <table className="tbl">
          <thead><tr><th>Incident</th><th>Entity</th><th>Severity</th><th>Confidence</th><th>Findings</th><th>Window</th><th>Respond</th></tr></thead>
          <tbody>
            {state.incidents.map((i) => (
              <tr key={i.id} className={selected === i.id ? "selected" : ""}>
                <td><button className="linkbtn" onClick={() => setSelected(i.id)}>{i.id}</button></td>
                <td>{i.entityValue}</td>
                <td><span className={`pill sev-${i.severity}`}>{i.severity}</span></td>
                <td>{(i.confidence * 100).toFixed(0)}%</td>
                <td>{i.findingIds.length}</td>
                <td className="mono small">{new Date(i.startTime).toISOString().slice(11, 16)}–{new Date(i.endTime).toISOString().slice(11, 16)}</td>
                <td>
                  <button className="btn small" onClick={() => onRespond(i.id, playbookFor(i.severity))}>Run {playbookFor(i.severity)}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function CasesPage({ state }: { state: TriadLabState | null }) {
  return (
    <section className="page">
      <h2>Case Docket</h2>
      <p className="lede">Structured cases with actions, approvals, and state — the Module 8 record.</p>
      {!state && <div className="card empty">Run a scenario and respond to an incident.</div>}
      {state && state.cases.length === 0 && <div className="card empty">No cases yet — respond to an incident from Correlations.</div>}
      {state?.cases.map((c) => (
        <div key={c.id} className="card casecard">
          <div className="rulehead">
            <strong>{c.id}</strong>
            <span className={`pill ${c.state === "resolved" ? "healthy" : "degraded"}`}>{c.state}</span>
          </div>
          <p className="small">{c.title} · confidence {(c.confidence * 100).toFixed(0)}% · {c.evidence.length} evidence items</p>
          {c.actions.length > 0 && (
            <table className="tbl small-tbl">
              <thead><tr><th>Action</th><th>Class</th><th>Result</th></tr></thead>
              <tbody>{c.actions.map((a, idx) => (
                <tr key={idx}><td>{a.action}</td><td>{a.class}</td><td className="small">{a.result}</td></tr>
              ))}</tbody>
            </table>
          )}
          {c.approvals.length > 0 && (
            <p className="small dim">Approvals: {c.approvals.map((a) => `${a.approver} → ${a.decision}`).join(" | ")}</p>
          )}
          <p className="small dim">Lessons: {c.lessons.join(" ")}</p>
        </div>
      ))}
    </section>
  );
}

function PlaybooksPage({ verifyState, idempotency }: { verifyState: boolean; idempotency: boolean }) {
  const rules: SigmaRule[] = bundledRules();
  return (
    <section className="page">
      <h2>Playbooks & Response Policy</h2>
      <p className="lede">Playbooks are data: state machines with approval gates, verification, and idempotency keys (Modules 9–10).</p>
      <div className="card">
        <h3>Bundled playbooks</h3>
        {BUNDLED_PLAYBOOKS.map((p) => (
          <div key={p.id} className="pb">
            <strong>{p.name}</strong>
            <pre className="mono small yaml">{p.steps.map((s) => s.state + (s.action ? ` [${s.action.name}]` : "")).join("  →  ")}</pre>
            <p className="small dim">max blast radius {p.maxBlastRadius} · verification {verifyState ? "enforced" : "OFF (202-trap mode)"} · idempotency {idempotency ? "on" : "off"}</p>
          </div>
        ))}
      </div>
      <div className="card">
        <h3>Policy-as-code excerpt (POL-004)</h3>
        <pre className="mono yaml">{`- id: POL-004
  action_class: C
  blast_radius_max: B1
  conditions:
    min_confidence: 0.85
    target_not_in: [tier:1, role:executive]
  approval: single-analyst
  rollback: documented
  on_deny: escalate`}</pre>
      </div>
      <div className="card">
        <h3>Action ledger keys (deterministic, replay-safe)</h3>
        <pre className="mono small yaml">{rules.slice(0, 1).map((r) => `pb-cred:<caseId>:<actionId>:<target> → sha256 → e.g. k-1a2b3c4d`)}</pre>
      </div>
    </section>
  );
}
