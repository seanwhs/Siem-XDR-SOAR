/**
 * normalize.ts — Module 3 in code: the layered schema strategy.
 * Normalize common security semantics, keep the raw event, emit data-quality
 * notes instead of silently passing undefined through.
 */
import type { DataQualityNote, NormalizedEvent, RawEvent, TelemetrySource } from "./types";

let uidCounter = 0;
export function resetUidCounter(): void {
  uidCounter = 0;
}

function nextUid(prefix: string): string {
  uidCounter += 1;
  return `${prefix}-${uidCounter.toString(16).padStart(6, "0")}`;
}

/** Severity mapping used by the simulator's vendor dialects. */
function severityFromFields(fields: Record<string, string | number | boolean>): number {
  const raw = String(fields.Severity ?? fields.Level ?? "low").toLowerCase();
  if (raw === "critical") return 5;
  if (raw === "high") return 4;
  if (raw === "medium" || raw === "warn" || raw === "warning") return 3;
  if (raw === "low") return 2;
  return 1;
}

const AUTH_FIELDS: Array<[string, string[]]> = [
  ["actor.user.name", ["User", "user", "userName", "Actor"]],
  ["src_endpoint.ip", ["SrcAddr", "SourceAddress", "ip", "ClientIP"]],
  ["dst_endpoint.name", ["Target", "Service", "service", "Host"]],
];
const PROCESS_FIELDS: Array<[string, string[]]> = [
  ["actor.user.name", ["User", "user", "SubjectUserName"]],
  ["command.line", ["CommandLine", "cmd", "Command"]],
  ["file.name", ["ProcessName", "Image", "process"]],
];
const NETWORK_FIELDS: Array<[string, string[]]> = [
  ["src_endpoint.ip", ["SrcAddr", "sourceAddress", "ClientIP"]],
  ["dst_endpoint.ip", ["DstAddr", "destinationAddress", "RemoteAddr"]],
  ["dst_endpoint.port", ["DstPort", "destPort"]],
];

/** Vendor signal fields copied verbatim into `attributes` for detection use. */
const ATTRIBUTE_KEYS = ["MFAMethodChanged", "DormantAccount", "Action", "Domain"];

function pickField(fields: Record<string, string | number | boolean>, aliases: string[]): string | undefined {
  for (const alias of aliases) {
    if (alias in fields) return String(fields[alias]);
  }
  return undefined;
}

/**
 * Classify the raw event into an OCSF class by vendor product hint and fields.
 */
export function classifyEvent(raw: RawEvent): { category_uid: number; class_uid: number; class_name: string; activity_id: number } {
  const f = raw.fields;
  const looksAuth = "EventType" in f && String(f.EventType).includes("auth");
  const looksProc = "CommandLine" in f || "Image" in f || "ProcessName" in f;
  const looksNet = "DstPort" in f || "destPort" in f;
  if (looksAuth || raw.product === "idp-x" || raw.product === "vpn-gw") {
    return { category_uid: 3, class_uid: 3002, class_name: "Authentication", activity_id: String(f.Result ?? f.Outcome ?? "").toUpperCase() === "SUCCESS" ? 2 : 3 };
  }
  if (looksProc) return { category_uid: 1, class_uid: 1007, class_name: "Process Activity", activity_id: 1 };
  if (looksNet) return { category_uid: 4, class_uid: 4001, class_name: "Network Connection", activity_id: 2 };
  if (raw.product === "cloud-iam" || raw.product === "cloud-audit") {
    return { category_uid: 3, class_uid: 3005, class_name: "Cloud API Activity", activity_id: 1 };
  }
  return { category_uid: 0, class_uid: 0, class_name: "Uncategorized", activity_id: 0 };
}

/**
 * Normalize one raw event against the source contract. Required-field
 * completeness is validated per event (the Trap Lab fix for schema drift).
 */
export function normalizeEvent(raw: RawEvent, source: TelemetrySource, contractVersion = "1.0.0"): NormalizedEvent {
  const dq: DataQualityNote[] = [];
  const cls = classifyEvent(raw);
  const aliases =
    cls.class_uid === 3002 || cls.class_uid === 3005 ? AUTH_FIELDS : cls.class_uid === 1007 ? PROCESS_FIELDS : cls.class_uid === 4001 ? NETWORK_FIELDS : [];

  const evt: NormalizedEvent = {
    metadata: { uid: nextUid("evt"), product: raw.product, version: contractVersion },
    category_uid: cls.category_uid,
    class_uid: cls.class_uid,
    class_name: cls.class_name,
    activity_id: cls.activity_id,
    severity_id: severityFromFields(raw.fields),
    status_id: String(raw.fields.Result ?? raw.fields.Outcome ?? "SUCCESS").toUpperCase() === "FAILURE" ? 2 : 1,
    time: raw.time,
    observed_at: raw.time, // simulator sets a transport delay when teaching latency
    actor: {},
    dataquality: dq,
    raw,
  };

  for (const [path, aliasList] of aliases) {
    const value = pickField(raw.fields, aliasList);
    if (value === undefined) continue;
    setPath(evt as unknown as Record<string, unknown>, path, value);
  }

  // copy vendor signal fields into attributes (detections match these)
  const attributes: Record<string, string> = {};
  for (const key of ATTRIBUTE_KEYS) {
    if (key in raw.fields) attributes[key] = String(raw.fields[key]);
  }
  if (Object.keys(attributes).length > 0) evt.attributes = attributes;

  // required-field completeness check — the defense that catches drift quietly
  for (const required of source.requiredFields) {
    const value = getPath(evt, required);
    if (value === undefined || value === "") {
      dq.push({ code: "missing-required-field", field: required, detail: `source ${source.id}: required field absent in vendor event` });
    }
  }

  // clock-skew guard: vendor timestamps far from our simulated now
  const vendorTime = Number(raw.fields.EventTime ?? raw.time);
  if (Math.abs(vendorTime - raw.time) > 30_000) {
    dq.push({ code: "clock-skew", detail: `vendor timestamp differs by ${Math.round(Math.abs(vendorTime - raw.time) / 1000)}s` });
  }

  return evt;
}

export function getPath(obj: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((acc, key) => {
    if (acc && typeof acc === "object" && key in (acc as Record<string, unknown>)) {
      return (acc as Record<string, unknown>)[key];
    }
    return undefined;
  }, obj);
}

function setPath(obj: Record<string, unknown>, path: string, value: unknown): void {
  const parts = path.split(".");
  let cur: Record<string, unknown> = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (typeof cur[parts[i]] !== "object" || cur[parts[i]] === null) cur[parts[i]] = {};
    cur = cur[parts[i]] as Record<string, unknown>;
  }
  cur[parts[parts.length - 1]] = value;
}

/** Value-shape drift detector: does a field's casing/shape still match its baseline? */
export function detectValueShapeDrift(samples: NormalizedEvent[], field: string, baseline: "lowercase" | "mixedcase"): boolean {
  const values = samples.map((s) => getPath(s, field)).filter((v): v is string => typeof v === "string");
  if (values.length < 3) return false;
  if (baseline === "mixedcase" && values.every((v) => v === v.toLowerCase())) return true;
  if (baseline === "lowercase" && values.some((v) => /[A-Z]/.test(v))) return true;
  return false;
}
