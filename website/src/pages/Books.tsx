import { useEffect, useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Search } from "lucide-react";
import { ChapterBody } from "@/components/Markdown";
import { loadDoc, loadManifest, searchDocs, type Chapter, type DocFile, type Manifest } from "@/lib/content";
import { cn } from "@/lib/utils";
import { markSelfCheck } from "@/lib/tracker";

type Rigor = "all" | "applied" | "analytical" | "deepdive";

const DOC_META: Record<string, { title: string; blurb: string }> = {
  "main-book": { title: "Main Book", blurb: "Twelve modules + glossary — the complete instructional text." },
  workbook: { title: "Companion Workbook", blurb: "Twelve labs, three worksheets, and the full answer key." },
  "student-guide": { title: "Student Guide", blurb: "Prep checklist, module summaries, checkpoints, action plan." },
};

export default function Books() {
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [docId, setDocId] = useState("main-book");
  const [docs, setDocs] = useState<Record<string, DocFile>>({});
  const [chapterId, setChapterId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [rigor, setRigor] = useState<Rigor>("all");

  useEffect(() => {
    loadManifest().then(setManifest);
  }, []);

  useEffect(() => {
    if (!manifest) return;
    const file = manifest.docs.find((d) => d.id === docId)?.file;
    if (file && !docs[docId]) {
      loadDoc(file).then((doc) => setDocs((prev) => ({ ...prev, [docId]: doc })));
    }
  }, [manifest, docId, docs]);

  const doc = docs[docId];
  const chapter: Chapter | undefined = useMemo(() => doc?.chapters.find((c) => c.id === chapterId) ?? doc?.chapters[0], [doc, chapterId]);
  const hits = useMemo(() => (doc ? searchDocs([{ id: docId, title: docId, doc }], query) : []), [doc, docId, query]);

  const filteredChapters = useMemo(() => {
    if (!doc) return [];
    if (rigor === "all") return doc.chapters;
    // rigor filter: keep chapters containing at least one rigor box of the mode (or all chapters when none match)
    const matching = doc.chapters.filter((c) => c.blocks.some((b) => b.kind === "box" && b.type === "RIGOR" && b.mode === rigor));
    return matching.length > 0 ? matching : doc.chapters;
  }, [doc, rigor]);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8">
      <div className="flex flex-wrap items-center gap-2 mb-6">
        {Object.entries(DOC_META).map(([id, meta]) => (
          <Button key={id} variant={docId === id ? "default" : "secondary"} size="sm" onClick={() => { setDocId(id); setChapterId(null); }}>
            {meta.title}
          </Button>
        ))}
        <div className="ml-auto flex items-center gap-2">
          {(["all", "applied", "analytical", "deepdive"] as Rigor[]).map((r) => (
            <button
              key={r}
              onClick={() => setRigor(r)}
              className={cn(
                "rounded-full px-3 py-1 text-xs font-bold border transition-colors",
                rigor === r ? "border-[color:var(--accent)] text-[color:var(--accent)] bg-[rgba(55,220,242,0.08)]" : "border-[color:var(--line)] text-[#9db2c2] hover:text-white",
              )}
            >
              {r === "all" ? "All modes" : r === "deepdive" ? "Deep-Dive" : r[0].toUpperCase() + r.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <div className="grid lg:grid-cols-[300px_1fr] gap-6">
        {/* Sidebar */}
        <aside className="no-print">
          <div className="relative mb-3">
            <Search className="absolute left-3 top-3 h-4 w-4 text-[#6b8aa0]" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search this document…" className="pl-9" />
          </div>
          {hits.length > 0 && (
            <div className="card rounded-xl border border-[color:var(--line)] bg-[color:var(--surface)] p-3 mb-3 max-h-56 overflow-y-auto">
              <div className="text-xs font-bold text-[color:var(--accent)] mb-2">{hits.length} matches</div>
              {hits.map((h, i) => (
                <button key={i} className="block w-full text-left text-xs text-[#b9cbd8] hover:text-white py-1.5 border-b border-[color:var(--line)] last:border-0" onClick={() => { setChapterId(h.chapterId); setQuery(""); }}>
                  <div className="font-semibold">{h.chapterTitle}</div>
                  <div className="opacity-70 line-clamp-2">{h.snippet}</div>
                </button>
              ))}
            </div>
          )}
          <nav className="rounded-xl border border-[color:var(--line)] bg-[color:var(--surface)] p-2 max-h-[70vh] overflow-y-auto">
            {filteredChapters.map((c) => (
              <button
                key={c.id}
                onClick={() => setChapterId(c.id)}
                className={cn(
                  "block w-full text-left text-sm rounded-lg px-3 py-2 my-0.5 transition-colors",
                  c.id === chapter?.id ? "bg-[color:var(--accent-deep)] text-white font-semibold" : "text-[#b9cbd8] hover:bg-[rgba(20,44,66,0.8)]",
                )}
              >
                {c.title}
              </button>
            ))}
            {filteredChapters.length === 0 && <div className="text-xs text-[#8fa5b5] p-3">Loading…</div>}
          </nav>
        </aside>

        {/* Reader */}
        <article className="reader min-w-0">
          {chapter ? (
            <>
              <div className="flex items-center gap-3 mb-5 pb-4 border-b border-[color:var(--line)]">
                <h1 className="text-3xl font-extrabold">{chapter.title}</h1>
                <Badge variant="gray" className="no-print">{DOC_META[docId]?.title}</Badge>
              </div>
              <ChapterBody blocks={chapter.blocks} />
              {chapter.title.includes("End-of-Module Checklist") && (
                <div className="no-print mt-6">
                  <Button onClick={() => markSelfCheck(`chapter-${chapter.id}`)}>Mark this module as studied</Button>
                </div>
              )}
            </>
          ) : (
            <div className="text-[#8fa5b5]">Loading document…</div>
          )}
        </article>
      </div>
    </div>
  );
}
