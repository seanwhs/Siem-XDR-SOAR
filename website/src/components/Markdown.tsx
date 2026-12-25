/**
 * Markdown.tsx — renders the masterclass block model (parse-md conventions)
 * with box styling, tables, figures, and a tiny regex syntax highlighter for
 * code fences (ts/js/yaml/json/bash/python).
 */
import { useMemo, type ReactNode } from "react";
import type { Block, DocFile, Run } from "@/lib/content";
import { assetUrl } from "@/lib/content";

const BOX_CLASSES: Record<string, string> = {
  KEYCONCEPT: "box-keyconcept",
  PITFALL: "box-pitfall",
  TRAP: "box-trap",
  FOURQ: "box-fourq",
  RIGOR: "box-rigor",
  INFO: "box-info",
  NOTE: "box-info",
};

const BOX_LABELS: Record<string, string> = {
  KEYCONCEPT: "Key Concept",
  PITFALL: "Pitfall",
  TRAP: "Pitfall Trap Lab",
  FOURQ: "The Four-Question Framework",
  RIGOR: "Rigor Mode",
  INFO: "Note",
  NOTE: "Note",
};

const RIGOR_LABEL: Record<string, string> = {
  applied: "Applied / Simulation",
  analytical: "Analytical / Standard",
  deepdive: "Deep-Dive / Formal",
};

function Runs({ runs }: { runs: Run[] }) {
  return (
    <>
      {runs.map((r, i) =>
        r.code ? (
          <code key={i}>{r.text}</code>
        ) : r.bold ? (
          <strong key={i}>{r.text}</strong>
        ) : r.italic ? (
          <em key={i}>{r.text}</em>
        ) : (
          <span key={i}>{r.text}</span>
        ),
      )}
    </>
  );
}

function boldLead(line: string): ReactNode {
  const m = /^(What|Why|When|How|Named trap|Scenario|Reproduction|Corrective derivation|Self-check|Answer|Note)\b[:.]?\s*(.*)$/.exec(line);
  if (m) {
    return (
      <>
        <span className="lead-word">{m[1]}: </span>
        <InlinePlain text={m[2]} />
      </>
    );
  }
  return <InlinePlain text={line} />;
}

function InlinePlain({ text }: { text: string }) {
  // minimal **bold**/`code` handling inside box bodies
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return (
    <>
      {parts.map((p, i) => {
        if (/^\*\*[^*]+\*\*$/.test(p)) return <strong key={i}>{p.slice(2, -2)}</strong>;
        if (/^`[^`]+`$/.test(p)) return <code key={i}>{p.slice(1, -1)}</code>;
        return <span key={i}>{p}</span>;
      })}
    </>
  );
}

function highlight(code: string, lang: string): ReactNode {
  const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  let html = escape(code);
  if (["yaml", "yml"].includes(lang)) {
    html = html
      .replace(/(^|\n)(\s*)([A-Za-z_][\w.-]*)(:)/g, '$1$2<span class="tok-key">$3</span>$4')
      .replace(/('[^']*'|"[^"]*")/g, '<span class="tok-str">$1</span>')
      .replace(/(^|\n)(\s*)#\s*(.*)/g, '$1$2<span class="tok-com"># $3</span>');
  } else if (["json"].includes(lang)) {
    html = html
      .replace(/"([^"\\]*(\\.[^"\\]*)*)"(?=\s*:)/g, '<span class="tok-key">"$1"</span>')
      .replace(/: ("(?:[^"\\]|\\.)*")/g, ': <span class="tok-str">$1</span>')
      .replace(/: (-?\d+\.?\d*)/g, ': <span class="tok-num">$1</span>');
  } else if (["ts", "tsx", "js", "typescript", "javascript"].includes(lang)) {
    html = html
      .replace(/(\/\/[^\n]*)/g, '<span class="tok-com">$1</span>')
      .replace(/('[^'\n]*'|"[^"\n]*"|`[^`]*`)/g, '<span class="tok-str">$1</span>')
      .replace(/\b(const|let|function|return|export|import|from|interface|type|class|new|await|async|for|of|if|else|while|throw|extends|implements|readonly|private|public)\b/g, '<span class="tok-key">$1</span>')
      .replace(/\b(\d+(_\d+)*)\b/g, '<span class="tok-num">$1</span>');
  } else if (["bash", "sh", "shell"].includes(lang)) {
    html = html
      .replace(/(^|\n)(\s*)#\s*(.*)/g, '$1$2<span class="tok-com"># $3</span>')
      .replace(/\b(npm|npx|node|cd|git|mkdir|cp|rm|echo|serve)\b/g, '<span class="tok-fn">$1</span>');
  } else if (["python", "py"].includes(lang)) {
    html = html
      .replace(/(#\s*[^\n]*)/g, '<span class="tok-com">$1</span>')
      .replace(/('[^'\n]*'|"[^"\n]*")/g, '<span class="tok-str">$1</span>')
      .replace(/\b(def|return|import|from|class|for|in|if|else|elif|with|as|while|try|except|raise|lambda)\b/g, '<span class="tok-key">$1</span>');
  }
  return <code dangerouslySetInnerHTML={{ __html: html }} />;
}

export function BlockRenderer({ block }: { block: Block }) {
  switch (block.kind) {
    case "heading": {
      const Tag = block.level === 2 ? "h2" : "h3";
      const text = block.text.replace(/&/g, "&amp;");
      const id = text.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60);
      return <Tag id={id}>{text}</Tag>;
    }
    case "para":
      return (
        <p>
          <Runs runs={block.runs} />
        </p>
      );
    case "bullets":
      return (
        <ul>
          {block.items.map((it, i) => (
            <li key={i}>
              <Runs runs={it} />
            </li>
          ))}
        </ul>
      );
    case "ordered":
      return (
        <ol className="list-decimal pl-6 mb-4 space-y-1">
          {block.items.map((it, i) => (
            <li key={i} className="leading-relaxed">
              <Runs runs={it.runs} />
            </li>
          ))}
        </ol>
      );
    case "code":
      return (
        <pre>
          <div className="text-[10px] uppercase tracking-wider text-[color:var(--accent)] mb-1 opacity-70">{block.lang}</div>
          {highlight(block.lines.join("\n"), block.lang)}
        </pre>
      );
    case "box": {
      const label = block.type === "RIGOR" ? RIGOR_LABEL[block.mode ?? ""] ?? "Rigor Mode" : BOX_LABELS[block.type] ?? "Note";
      return (
        <div className={`box ${BOX_CLASSES[block.type] ?? "box-info"}`}>
          <div className="box-title">
            {label}
            {block.title ? `: ${block.title}` : ""}
          </div>
          {block.body.map((line, i) => (
            <p key={i}>{boldLead(line)}</p>
          ))}
        </div>
      );
    }
    case "table":
      return (
        <div className="overflow-x-auto -mx-2 px-2 mb-5">
          <table>
            <thead>
              <tr>
                {block.rows[0]?.map((c, i) => (
                  <th key={i}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.slice(1).map((row, ri) => (
                <tr key={ri}>
                  {row.map((c, ci) => (
                    <td key={ci}>
                      <InlinePlain text={c} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "image":
      return (
        <figure>
          <img src={assetUrl(block.path)} alt={block.caption} loading="lazy" />
          {block.caption ? <figcaption>{block.caption}</figcaption> : null}
        </figure>
      );
    case "hr":
      return <hr className="my-6 border-[color:var(--line)]" />;
    default:
      return null;
  }
}

export function ChapterBody({ blocks }: { blocks: Block[] }) {
  return (
    <>
      {blocks.map((b, i) => (
        <BlockRenderer key={i} block={b} />
      ))}
    </>
  );
}
