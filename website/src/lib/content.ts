/** Content loading + client-side search across docs and tutorials. */
import { withBase } from "@/lib/utils";

export type Block =
  | { kind: "heading"; level: number; text: string }
  | { kind: "para"; runs: Run[] }
  | { kind: "bullets"; items: Run[][] }
  | { kind: "ordered"; items: Array<{ num: string; runs: Run[] }> }
  | { kind: "code"; lang: string; lines: string[] }
  | { kind: "box"; type: string; title: string; body: string[]; mode?: string }
  | { kind: "table"; rows: string[][] }
  | { kind: "image"; caption: string; path: string }
  | { kind: "hr" };

export interface Run {
  text: string;
  bold: boolean;
  italic: boolean;
  code: boolean;
}

export interface Chapter {
  id: string;
  title: string;
  blocks: Block[];
}

export interface DocFile {
  doc: string;
  chapters: Chapter[];
}

export interface Manifest {
  docs: Array<{ id: string; title: string; file: string; kind: string }>;
  tutorials: Array<{ id: string; title: string; file: string }>;
}

export async function loadManifest(): Promise<Manifest> {
  const res = await fetch(withBase("/content/manifest.json"));
  return res.json();
}

export async function loadDoc(file: string): Promise<DocFile> {
  const res = await fetch(withBase(file));
  return res.json();
}

export async function loadTutorialMd(file: string): Promise<string> {
  const res = await fetch(withBase(file));
  return res.text();
}

/** Resolve content image paths to the portal's /assets directory. */
export function assetUrl(path: string): string {
  const name = path.split("/").pop() ?? path;
  return withBase(`/assets/${name}`);
}

export interface SearchHit {
  docId: string;
  docTitle: string;
  chapterId: string;
  chapterTitle: string;
  snippet: string;
}

export function searchDocs(docs: Array<{ id: string; title: string; doc: DocFile }>, query: string): SearchHit[] {
  const q = query.toLowerCase().trim();
  if (q.length < 2) return [];
  const hits: SearchHit[] = [];
  for (const { id, title, doc } of docs) {
    for (const ch of doc.chapters) {
      const text = chapterText(ch.blocks);
      const idx = text.toLowerCase().indexOf(q);
      if (idx === -1) continue;
      const start = Math.max(0, idx - 60);
      const snippet = "…" + text.slice(start, idx + q.length + 90).trim() + "…";
      hits.push({ docId: id, docTitle: title, chapterId: ch.id, chapterTitle: ch.title, snippet });
      if (hits.length >= 40) return hits;
    }
  }
  return hits;
}

function chapterText(blocks: Block[]): string {
  const parts: string[] = [];
  for (const b of blocks) {
    if (b.kind === "heading") parts.push(b.text);
    else if (b.kind === "para") parts.push(b.runs.map((r) => r.text).join(""));
    else if (b.kind === "bullets") b.items.forEach((it) => parts.push(it.map((r) => r.text).join("")));
    else if (b.kind === "ordered") b.items.forEach((it) => parts.push(it.runs.map((r) => r.text).join("")));
    else if (b.kind === "box") parts.push(b.body.join(" "));
    else if (b.kind === "table") b.rows.forEach((row) => parts.push(row.join(" ")));
    else if (b.kind === "code") parts.push(b.lines.join(" "));
  }
  return parts.join("  ").replace(/\s+/g, " ");
}
