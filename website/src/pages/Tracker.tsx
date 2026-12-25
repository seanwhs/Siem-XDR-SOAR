import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Download, RotateCcw, UploadCloud } from "lucide-react";
import { MODULES, MODULE_TITLES, exportTracker, importTracker, loadTracker, recordGameScore, resetTracker } from "@/lib/tracker";

export default function Tracker() {
  const [state, setState] = useState(() => loadTracker());
  const [note, setNote] = useState("");
  const importRef = useRef<HTMLInputElement>(null);

  const refresh = () => setState(loadTracker());

  const exportJson = () => {
    const blob = new Blob([exportTracker()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `triad-tracker-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const csv = () => {
    const rows = [["type", "id", "label", "timestamp"]];
    for (const [id, ts] of Object.entries(state.visited)) rows.push(["visited", id, id, ts]);
    for (const [id, ts] of Object.entries(state.labCompleted)) rows.push(["lab-completed", id, id, ts]);
    for (const [id, ts] of Object.entries(state.selfCheckCorrect)) rows.push(["self-check-correct", id, id, ts]);
    // problem bank export: the twelve module checklists as CSV too
    for (const m of MODULES) rows.push(["problem-bank", m, MODULE_TITLES[m], ""]);
    return rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n");
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8">
      <div className="flex flex-wrap items-center gap-3 mb-2">
        <h1 className="text-3xl font-extrabold">Mastery Tracker</h1>
        <Badge variant="gray">localStorage only · nothing leaves your device</Badge>
      </div>
      <p className="text-[#9db2c2] text-sm mb-6 max-w-3xl">
        Visits are recorded automatically as you browse. Mark labs and self-checks yourself, print worksheets from the workbook,
        and export JSON (re-importable) or CSV (problem bank) — the standard local-tools toolkit from Module 12's philosophy:
        measure outcomes, keep the data yours.
      </p>

      <div className="grid lg:grid-cols-[1fr_320px] gap-6">
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle className="text-lg">Modules visited ({MODULES.filter((m) => state.visited[m]).length}/12)</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {MODULES.map((m) => {
                const visited = Boolean(state.visited[m]);
                const studied = Boolean(state.selfCheckCorrect[`chapter-${m}`]) || Boolean(state.selfCheckCorrect[`m-${m}`]);
                return (
                  <div key={m} className="flex items-center gap-3 text-sm">
                    <Badge variant={studied ? "mint" : visited ? "default" : "gray"}>{studied ? "studied" : visited ? "visited" : "not yet"}</Badge>
                    <span className="flex-1">{MODULE_TITLES[m]}</span>
                    {!studied && (
                      <Button size="sm" variant="secondary" onClick={() => { importTracker(localStorage.getItem("triad.tracker.v1") ?? "{}"); markSelfCheckLocal(m); refresh(); }}>
                        Mark studied
                      </Button>
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-lg">Labs completed ({Object.keys(state.labCompleted).length}/12)</CardTitle></CardHeader>
            <CardContent className="grid sm:grid-cols-2 gap-2">
              {MODULES.map((m) => {
                const labId = `lab-${m}`;
                const done = Boolean(state.labCompleted[labId]);
                return (
                  <Button key={m} size="sm" variant={done ? "default" : "secondary"} onClick={() => { if (!done) { markLab(labId); } else { unmarkLab(labId); } refresh(); }}>
                    {done ? "✓" : "○"} Lab {m.slice(1)}
                  </Button>
                );
              })}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle className="text-lg">Data tools</CardTitle></CardHeader>
            <CardContent className="space-y-2 no-print">
              <Button className="w-full" variant="secondary" onClick={exportJson}><Download className="h-4 w-4" /> Export JSON (re-importable)</Button>
              <Button className="w-full" variant="secondary" onClick={() => downloadText(csv(), "triad-tracker.csv", "text/csv")}><Download className="h-4 w-4" /> Export CSV + problem bank</Button>
              <input
                ref={importRef}
                type="file"
                accept="application/json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  f.text().then((t) => {
                    try {
                      setState(importTracker(t));
                      setNote("Tracker imported.");
                    } catch (err) {
                      setNote(`Import failed: ${(err as Error).message}`);
                    }
                  });
                }}
              />
              <Button className="w-full" variant="outline" onClick={() => importRef.current?.click()}><UploadCloud className="h-4 w-4" /> Re-import JSON</Button>
              <Button className="w-full" variant="danger" onClick={() => { resetTracker(); refresh(); setNote("Tracker reset."); }}><RotateCcw className="h-4 w-4" /> Reset everything</Button>
              <Button className="w-full" variant="ghost" onClick={() => window.print()}>Print this page (worksheet style)</Button>
              {note && <div className="text-xs text-[#ffb45c]">{note}</div>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-lg">Defense Grid best score</CardTitle></CardHeader>
            <CardContent>
              <div className="text-3xl font-extrabold text-[color:var(--accent)]">{state.gameBestScore}</div>
              <Button size="sm" variant="secondary" className="mt-2" onClick={() => { recordGameScore(state.gameBestScore); refresh(); }}>
                Refresh
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );

  function markSelfCheckLocal(m: string) {
    // re-uses tracker's selfCheckCorrect via import round-trip on current state
    const raw = localStorage.getItem("triad.tracker.v1") ?? "{}";
    const parsed = JSON.parse(raw);
    parsed.selfCheckCorrect = parsed.selfCheckCorrect ?? {};
    parsed.selfCheckCorrect[`m-${m}`] = new Date().toISOString();
    localStorage.setItem("triad.tracker.v1", JSON.stringify(parsed));
  }
  function markLab(labId: string) {
    const raw = localStorage.getItem("triad.tracker.v1") ?? "{}";
    const parsed = JSON.parse(raw);
    parsed.labCompleted = parsed.labCompleted ?? {};
    parsed.labCompleted[labId] = new Date().toISOString();
    localStorage.setItem("triad.tracker.v1", JSON.stringify(parsed));
  }
  function unmarkLab(labId: string) {
    const raw = localStorage.getItem("triad.tracker.v1") ?? "{}";
    const parsed = JSON.parse(raw);
    if (parsed.labCompleted) delete parsed.labCompleted[labId];
    localStorage.setItem("triad.tracker.v1", JSON.stringify(parsed));
  }
}

function downloadText(text: string, name: string, mime: string) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
