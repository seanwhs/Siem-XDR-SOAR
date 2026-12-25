import { useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { ChapterBody } from "@/components/Markdown";
import { loadManifest, type Manifest } from "@/lib/content";
import { parseMarkdown, tutorialTitle } from "@/lib/tutorials";
import { cn } from "@/lib/utils";

export default function Tutorials() {
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [cache, setCache] = useState<Record<string, string>>({});
  const [current, setCurrent] = useState<string | null>(null);

  useEffect(() => {
    loadManifest().then((m) => {
      setManifest(m);
      setCurrent(m.tutorials[0]?.id ?? null);
    });
  }, []);

  useEffect(() => {
    if (!manifest || !current || cache[current]) return;
    const file = manifest.tutorials.find((t) => t.id === current)?.file;
    if (file) {
      fetch(file)
        .then((r) => r.text())
        .then((md) => setCache((prev) => ({ ...prev, [current]: md })));
    }
  }, [manifest, current, cache]);

  const md = current ? cache[current] : null;
  const blocks = useMemo(() => (md ? parseMarkdown(md) : []), [md]);
  const titles = useMemo(() => {
    const map: Record<string, string> = {};
    for (const t of manifest?.tutorials ?? []) map[t.id] = cache[t.id] ? tutorialTitle(t.id, cache[t.id]) : t.id;
    return map;
  }, [manifest, cache]);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8">
      <div className="mb-6">
        <h1 className="text-3xl font-extrabold">Multi-Part Tutorial Series</h1>
        <p className="text-[#9db2c2] mt-1">Build TriadLab end to end — every part uses The Target → The Concept → The Implementation → The Verification.</p>
      </div>
      <div className="grid lg:grid-cols-[300px_1fr] gap-6">
        <aside className="no-print">
          <nav className="rounded-xl border border-[color:var(--line)] bg-[color:var(--surface)] p-2 max-h-[75vh] overflow-y-auto">
            {(manifest?.tutorials ?? []).map((t) => (
              <button
                key={t.id}
                onClick={() => setCurrent(t.id)}
                className={cn(
                  "block w-full text-left text-sm rounded-lg px-3 py-2 my-0.5 transition-colors",
                  t.id === current ? "bg-[color:var(--accent-deep)] text-white font-semibold" : "text-[#b9cbd8] hover:bg-[rgba(20,44,66,0.8)]",
                )}
              >
                {titles[t.id] ?? t.id}
              </button>
            ))}
          </nav>
        </aside>
        <article className="reader min-w-0">
          {md ? (
            <>
              <Badge variant="gray" className="mb-4 no-print">tutorials/{current}.md — verbatim from the repository</Badge>
              <ChapterBody blocks={blocks} />
            </>
          ) : (
            <div className="text-[#8fa5b5]">Loading tutorial…</div>
          )}
        </article>
      </div>
    </div>
  );
}
