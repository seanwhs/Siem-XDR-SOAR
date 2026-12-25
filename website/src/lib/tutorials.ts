/** Minimal markdown → block parser for the tutorial .md files (same
 * conventions as the masterclass content: headings, paragraphs, bullets,
 * ordered lists, fenced code, GFM tables, images, bold/inline code). */
import type { Block } from "@/lib/content";

function inline(text: string): Block extends { kind: "para"; runs: infer R } ? R : never[] {
  const runs: Array<{ text: string; bold: boolean; italic: boolean; code: boolean }> = [];
  let rest = text;
  const re = /(\*\*([^*]+)\*\*|\*([^*]+)\*|`([^`]+)`|\[([^\]]+)\]\(([^)]+)\))/;
  while (rest.length > 0) {
    const m = re.exec(rest);
    if (!m) {
      runs.push({ text: rest, bold: false, italic: false, code: false });
      break;
    }
    if (m.index > 0) runs.push({ text: rest.slice(0, m.index), bold: false, italic: false, code: false });
    if (m[2] !== undefined) runs.push({ text: m[2], bold: true, italic: false, code: false });
    else if (m[3] !== undefined) runs.push({ text: m[3], bold: false, italic: true, code: false });
    else if (m[4] !== undefined) runs.push({ text: m[4], bold: false, italic: false, code: true });
    else if (m[5] !== undefined) runs.push({ text: `${m[5]} (${m[6]})`, bold: false, italic: false, code: false });
    rest = rest.slice(m.index + m[0].length);
  }
  return runs.filter((r) => r.text.length > 0) as never;
}

export function parseMarkdown(md: string): Block[] {
  const lines = md.split("\n");
  const blocks: Block[] = [];
  let i = 0;
  let para: string[] = [];
  const flush = () => {
    if (para.length > 0) {
      blocks.push({ kind: "para", runs: inline(para.join(" ")) });
      para = [];
    }
  };
  while (i < lines.length) {
    const t = lines[i].trim();
    if (t.startsWith("```")) {
      flush();
      const lang = t.slice(3).trim() || "text";
      const code: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        code.push(lines[i]);
        i += 1;
      }
      i += 1;
      blocks.push({ kind: "code", lang, lines: code });
      continue;
    }
    if (/^#{1,3}\s+/.test(t)) {
      flush();
      blocks.push({ kind: "heading", level: t.match(/^#+/)![0].length, text: t.replace(/^#+\s+/, "") });
      i += 1;
      continue;
    }
    if (t.startsWith("|") && i + 1 < lines.length && /^\|[\s:|-]+\|/.test(lines[i + 1].trim())) {
      flush();
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        rows.push(lines[i].trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim()));
        i += 1;
      }
      blocks.push({ kind: "table", rows: rows.filter((r) => !r.every((c) => /^:?-{2,}:?$/.test(c) || c === "")) });
      continue;
    }
    if (/^[-*]\s+/.test(t)) {
      flush();
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ""));
        i += 1;
      }
      blocks.push({ kind: "bullets", items: items.map((it) => inline(it)) });
      continue;
    }
    if (/^\d+\.\s+/.test(t)) {
      flush();
      const items: Array<{ num: string; runs: never[] }> = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        const m = /^\s*(\d+)\.\s+(.*)$/.exec(lines[i])!;
        items.push({ num: m[1], runs: inline(m[2]) });
        i += 1;
      }
      blocks.push({ kind: "ordered", items: items as never });
      continue;
    }
    if (/^>\s?/.test(t)) {
      flush();
      const body: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        const inner = lines[i].trim().replace(/^>\s?/, "");
        if (inner.trim()) body.push(inner.trim());
        i += 1;
      }
      blocks.push({ kind: "box", type: "INFO", title: "", body });
      continue;
    }
    if (t === "") {
      flush();
      i += 1;
      continue;
    }
    para.push(t);
    i += 1;
  }
  flush();
  return blocks;
}

export interface Tutorial {
  id: string;
  title: string;
  md: string;
}

export function tutorialTitle(id: string, md: string): string {
  const h1 = /^#\s+(.+)$/m.exec(md);
  if (h1) return h1[1];
  return id;
}
