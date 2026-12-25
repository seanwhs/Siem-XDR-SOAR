import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ExternalLink, Maximize2, Minimize2, RotateCcw } from "lucide-react";
import { withBase } from "@/lib/utils";

const TUTORIAL_BASE = withBase("/tutorials").replace(/\/$/, "");

export default function LiveDemo() {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // TriadLab listens for this message and clears its sandbox state.
  const resetSandbox = () => {
    frameRef.current?.contentWindow?.postMessage("triadlab:reset", "*");
    setLoaded(false);
    setTimeout(() => setLoaded(true), 400);
  };

  const toggleFullscreen = () => {
    const el = wrapRef.current;
    if (!el) return;
    if (!fullscreen && el.requestFullscreen) {
      el.requestFullscreen().then(() => setFullscreen(true)).catch(() => setFullscreen(false));
    } else if (fullscreen && document.exitFullscreen) {
      document.exitFullscreen().then(() => setFullscreen(false));
    }
  };

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8">
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <h1 className="text-3xl font-extrabold">Live Demo — TriadLab</h1>
        <Badge variant="amber">Running in client-side sandbox mode</Badge>
        <div className="ml-auto flex flex-wrap gap-2 no-print">
          <Button variant="secondary" size="sm" onClick={resetSandbox}>
            <RotateCcw className="h-4 w-4" /> Reset / sandbox state
          </Button>
          <Button variant="secondary" size="sm" onClick={toggleFullscreen}>
            {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />} Full screen
          </Button>
          <Button asChild variant="outline" size="sm">
            <a href="https://github.com/" target="_blank" rel="noreferrer" title="Source lives in the repository: app/src/engine">
              <ExternalLink className="h-4 w-4" /> View source
            </a>
          </Button>
          <Button asChild variant="outline" size="sm">
            <a href={TUTORIAL_BASE.startsWith("http") ? TUTORIAL_BASE : withBase("/tutorials/part-06-soar-playbooks-policy.md")} target="_blank" rel="noreferrer">
              Open tutorial step
            </a>
          </Button>
        </div>
      </div>

      <p className="text-[#9db2c2] text-sm mb-4 max-w-3xl">
        This is the complete TriadLab reference application, compiled and embedded from <code className="text-[color:var(--accent)]">website/public/app/</code>.
        Everything runs locally: scenario telemetry is generated deterministically in your browser, state persists to localStorage only, and no
        network call leaves this page. For the full-stack experience (or to develop), clone the repo and run <code className="text-[color:var(--accent)]">cd app && npm install && npm run dev</code>.
      </p>

      <div
        ref={wrapRef}
        className="rounded-2xl border border-[color:var(--line)] overflow-hidden bg-[#0e2136]"
        style={fullscreen ? { paddingTop: "3.5rem" } : undefined}
      >
        <div className="flex items-center gap-2 px-4 py-2 bg-[color:var(--surface)] border-b border-[color:var(--line)]">
          <span className="h-2.5 w-2.5 rounded-full bg-[#ff8b8b]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#ffb45c]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#57d9a3]" />
          <span className="ml-3 text-xs text-[#8fa5b5] font-mono">app/index.html — sandboxed iframe</span>
          <Badge variant="amber" className="ml-auto">client-side sandbox</Badge>
        </div>
        <iframe
          ref={frameRef}
          src={withBase("/app/index.html")}
          title="TriadLab live demo"
          onLoad={() => setLoaded(true)}
          sandbox="allow-scripts allow-same-origin allow-downloads allow-modals allow-popups"
          className="w-full bg-[#0b1220]"
          style={{ height: fullscreen ? "calc(100vh - 7rem)" : 760, border: 0 }}
        />
      </div>

      {!loaded && <div className="text-xs text-[#8fa5b5] mt-2">Loading the simulator… If nothing appears, check that your browser allows same-origin iframes with scripts.</div>}

      <div className="mt-6 grid sm:grid-cols-3 gap-3 text-sm no-print">
        <div className="rounded-xl border border-[color:var(--line)] p-4">
          <div className="font-bold text-[color:var(--accent)] mb-1">Try this first</div>
          <div className="text-[#b9cbd8]">Run scenario <em>ato-chain</em>, open Correlations, and respond with the mapped playbook.</div>
        </div>
        <div className="rounded-xl border border-[color:var(--line)] p-4">
          <div className="font-bold text-[color:var(--accent)] mb-1">Break it (safely)</div>
          <div className="text-[#b9cbd8]">Switch off <em>Verify observed state</em>, run <em>false-success</em> behavior via responding to an incident — see the 202 trap.</div>
        </div>
        <div className="rounded-xl border border-[color:var(--line)] p-4">
          <div className="font-bold text-[color:var(--accent)] mb-1">Defend the pipeline</div>
          <div className="text-[#b9cbd8]">Enable quotas, run scenario <em>alert-flood</em>, and watch Tier-1 stay healthy while noise is quarantined.</div>
        </div>
      </div>
    </div>
  );
}
