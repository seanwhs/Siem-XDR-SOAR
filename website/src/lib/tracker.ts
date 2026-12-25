/**
 * Mastery tracker — localStorage only (no backend, no cookies).
 * Tracks visited modules, completed labs, and correct self-checks with
 * timestamps; supports export, re-import, and reset.
 */
const KEY = "triad.tracker.v1";

export interface TrackerState {
  visited: Record<string, string>; // module id -> ISO timestamp
  labCompleted: Record<string, string>; // lab id -> ISO timestamp
  selfCheckCorrect: Record<string, string>; // question id -> ISO timestamp
  gameBestScore: number;
  updatedAt: string;
}

export const MODULES = [
  "m01", "m02", "m03", "m04", "m05", "m06", "m07", "m08", "m09", "m10", "m11", "m12",
];

export const MODULE_TITLES: Record<string, string> = {
  m01: "M1 · The Modern SOC and the Triad Mindset",
  m02: "M2 · Telemetry Engineering and Collection Contracts",
  m03: "M3 · The Data Plane: Normalization, OCSF, and the Data Contract",
  m04: "M4 · SIEM in Practice: Search, Correlation, and the Analyst Workflow",
  m05: "M5 · Detection Engineering and Sigma",
  m06: "M6 · ATT&CK-Informed Coverage and Adversary Emulation",
  m07: "M7 · XDR: Cross-Domain Correlation and Entity Risk",
  m08: "M8 · Case Management, Evidence, and the Investigation Workflow",
  m09: "M9 · SOAR: Playbooks, Automation Safety, and Idempotency",
  m10: "M10 · Decision Semantics: State Machines, Blast Radius, and Policy-as-Code",
  m11: "M11 · Resilience and Security of the Security Stack",
  m12: "M12 · Metrics, Maturity, and the Road to the Decision Fabric",
};

export function loadTracker(): TrackerState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as TrackerState;
  } catch {
    /* ignore */
  }
  return { visited: {}, labCompleted: {}, selfCheckCorrect: {}, gameBestScore: 0, updatedAt: new Date().toISOString() };
}

function save(state: TrackerState): TrackerState {
  state.updatedAt = new Date().toISOString();
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage unavailable */
  }
  return state;
}

export function markVisited(id: string): TrackerState {
  const state = loadTracker();
  if (!state.visited[id]) {
    state.visited[id] = new Date().toISOString();
    return save(state);
  }
  return state;
}

export function markLabCompleted(id: string): TrackerState {
  const state = loadTracker();
  state.labCompleted[id] = new Date().toISOString();
  return save(state);
}

export function markSelfCheck(id: string): TrackerState {
  const state = loadTracker();
  state.selfCheckCorrect[id] = new Date().toISOString();
  return save(state);
}

export function recordGameScore(score: number): TrackerState {
  const state = loadTracker();
  if (score > state.gameBestScore) {
    state.gameBestScore = score;
    return save(state);
  }
  return state;
}

export function resetTracker(): TrackerState {
  return save({ visited: {}, labCompleted: {}, selfCheckCorrect: {}, gameBestScore: 0, updatedAt: new Date().toISOString() });
}

export function exportTracker(): string {
  return JSON.stringify({ app: "triad-tracker", version: 1, state: loadTracker() }, null, 2);
}

export function importTracker(json: string): TrackerState {
  const parsed = JSON.parse(json) as { app?: string; version?: number; state?: TrackerState };
  const incoming = parsed.state ?? (parsed as unknown as TrackerState);
  if (!incoming || typeof incoming !== "object" || !incoming.visited) {
    throw new Error("Not a Triad tracker export");
  }
  return save({
    visited: incoming.visited ?? {},
    labCompleted: incoming.labCompleted ?? {},
    selfCheckCorrect: incoming.selfCheckCorrect ?? {},
    gameBestScore: incoming.gameBestScore ?? 0,
    updatedAt: new Date().toISOString(),
  });
}
