/**
 * rules.ts — Module 5 in code: a Sigma-flavored rule language.
 * A tiny YAML subset parser (mappings, sequences, scalars) plus a compiler
 * that turns selections + modifiers into predicates over NormalizedEvent.
 * Supported modifiers: |contains, |startswith, |endswith, |re, |eq (default).
 */
import type { NormalizedEvent, Severity, SigmaRule } from "./types";
import { getPath } from "./normalize";

// ── Minimal YAML subset parser ──────────────────────────────────────────────

type YamlNode = string | number | boolean | string[] | YamlMap;
interface YamlMap { [key: string]: YamlNode }

function parseScalar(token: string): string | number | boolean {
  const t = token.trim();
  if (t.startsWith("'") && t.endsWith("'")) return t.slice(1, -1);
  if (t.startsWith('"') && t.endsWith('"')) return t.slice(1, -1);
  if (/^-?\d+$/.test(t)) return Number(t);
  if (t === "true") return true;
  if (t === "false") return false;
  return t;
}

/**
 * Parse the YAML subset used by TriadLab rules: 2-space indent, `key: value`,
 * `key:` starting a nested map or a sequence (`- item`).
 */
export function parseYamlSubset(text: string): YamlMap {
  const lines = text.split("\n").filter((l) => l.trim() !== "" && !l.trim().startsWith("#"));
  let pos = 0;

  function parseBlock(indent: number): YamlMap {
    const map: YamlMap = {};
    while (pos < lines.length) {
      const line = lines[pos];
      const lineIndent = line.length - line.trimStart().length;
      const trimmed = line.trim();
      if (lineIndent < indent || (lineIndent === indent && trimmed.startsWith("- "))) break;
      if (lineIndent > indent) throw new Error(`Unexpected indent at: ${line}`);
      const match = /^([^:]+):\s*(.*)$/.exec(trimmed);
      if (!match) throw new Error(`Cannot parse line: ${line}`);
      const key = match[1].trim();
      const rest = match[2].trim();
      pos += 1;
      if (rest === "") {
        if (pos < lines.length && lines[pos].trim().startsWith("- ") && lines[pos].length - lines[pos].trimStart().length > indent) {
          const itemIndent = lines[pos].length - lines[pos].trimStart().length;
          const items: string[] = [];
          while (pos < lines.length) {
            const itemLine = lines[pos];
            const itemLineIndent = itemLine.length - itemLine.trimStart().length;
            const itemTrim = itemLine.trim();
            if (itemLineIndent !== itemIndent || !itemTrim.startsWith("- ")) break;
            items.push(itemTrim.slice(2).trim());
            pos += 1;
          }
          map[key] = items;
        } else if (pos < lines.length && lines[pos].trim() !== "" && lines[pos].length - lines[pos].trimStart().length > indent) {
          map[key] = parseBlock(lines[pos].length - lines[pos].trimStart().length);
        } else {
          map[key] = "";
        }
      } else {
        map[key] = parseScalar(rest);
      }
    }
    return map;
  }

  return parseBlock(0);
}

// ── Rule compiler ───────────────────────────────────────────────────────────

type Predicate = (evt: NormalizedEvent) => boolean;

function compileCondition(value: string | string[] | number, path: string): Predicate {
  const [rawPath, ...modifiers] = path.split("|");
  const mod = new Set(modifiers);
  return (evt: NormalizedEvent) => {
    const actual = getPath(evt, rawPath);
    if (actual === undefined) return false;
    const actualStr = String(actual);
    const expected = Array.isArray(value) ? value.map(String) : [String(value)];
    for (const exp of expected) {
      if (mod.has("re") ? new RegExp(exp, "i").test(actualStr) : null) return true;
      if (mod.has("contains") && actualStr.toLowerCase().includes(exp.toLowerCase())) return true;
      if (mod.has("startswith") && actualStr.toLowerCase().startsWith(exp.toLowerCase())) return true;
      if (mod.has("endswith") && actualStr.toLowerCase().endsWith(exp.toLowerCase())) return true;
      if (mod.size === 0 && actualStr === exp) return true;
    }
    return false;
  };
}

export interface CompiledRule {
  rule: SigmaRule;
  predicates: Array<{ name: string; predicate: Predicate }>;
  /** evaluate `condition` against named selections */
  evaluate: (evt: NormalizedEvent) => boolean;
  /** true if this rule's logsource matches the event class */
  appliesTo: (evt: NormalizedEvent) => boolean;
}

export function compileRule(rule: SigmaRule): CompiledRule {
  const selection = rule.detection.selection;
  const predicates: Array<{ name: string; predicate: Predicate }> = [];
  for (const [path, value] of Object.entries(selection)) {
    predicates.push({ name: path, predicate: compileCondition(value, path) });
  }
  const condition = rule.detection.condition.trim();

  const appliesTo: (evt: NormalizedEvent) => boolean = (evt) => {
    if (rule.logsource.class_uid !== undefined && rule.logsource.class_uid !== evt.class_uid) return false;
    return true;
  };

  // condition grammar: "selection" (default = AND of all predicates),
  // "sel1 and not sel2", "1 of sel*"
  const evaluate: (evt: NormalizedEvent) => boolean = (evt) => {
    const nameToResult = new Map<string, boolean>();
    for (const p of predicates) nameToResult.set(p.name, p.predicate(evt));

    const notMatch = /([a-z0-9_]+)\s+and\s+not\s+([a-z0-9_]+)/i.exec(condition);
    if (notMatch) return Boolean(nameToResult.get(notMatch[1]) && !nameToResult.get(notMatch[2]));

    const someMatch = /(\d+)\s+of\s+([a-z0-9_*]+)/i.exec(condition);
    if (someMatch) {
      const needed = Number(someMatch[1]);
      const pattern = someMatch[2].replace(/\*/g, "");
      const hits = [...nameToResult.entries()].filter(([k, v]) => k.startsWith(pattern) && v).length;
      return hits >= needed;
    }

    // "selection" (or unknown name): all predicates must hold
    return predicates.every((p) => p.predicate(evt));
  };

  return { rule, predicates, evaluate, appliesTo };
}

/** Parse YAML text into a SigmaRule with validation of required fields. */
export function parseRuleYaml(text: string, owner = "detection-engineering"): SigmaRule {
  const map = parseYamlSubset(text);
  const title = String(map.title ?? "");
  if (!title) throw new Error("Rule is missing a title");
  const detection = map.detection as YamlMap | undefined;
  if (!detection || !detection.condition) throw new Error("Rule is missing detection.condition");
  const selection: Record<string, string | string[] | number> = {};
  const sel = (detection.selection ?? {}) as YamlMap;
  for (const [k, v] of Object.entries(sel)) {
    if (Array.isArray(v)) selection[k] = v;
    else if (typeof v === "number") selection[k] = v;
    else selection[k] = String(v);
  }
  const logsource = (map.logsource ?? {}) as YamlMap;
  const tags = Array.isArray(map.tags) ? map.tags.map(String) : [];
  const falsepositives = Array.isArray(map.falsepositives) ? map.falsepositives.map(String) : [];
  const level = String(map.level ?? "medium") as Severity;
  return {
    id: String(map.id ?? `rule-${Math.abs(hashCode(text))}`),
    title,
    status: (String(map.status ?? "test") as SigmaRule["status"]) ?? "test",
    description: String(map.description ?? ""),
    tags,
    logsource: { category: String(logsource.category ?? ""), product: String(logsource.product ?? ""), class_uid: logsource.class_uid !== undefined ? Number(logsource.class_uid) : undefined },
    detection: { selection, condition: String(detection.condition) },
    falsepositives,
    level,
    stage: (String(map.stage ?? "test") as SigmaRule["stage"]) ?? "test",
    owner,
    response: String(map.response ?? "Review matched events, gather entity context, escalate per runbook."),
  };
}

export function hashCode(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return h;
}
