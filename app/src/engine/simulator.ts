/**
 * simulator.ts — the scenario engine. Generates raw vendor telemetry over a
 * simulated window: a benign baseline plus injectable attack chains and faults.
 * All figures are illustrative modeling parameters (no real environments).
 */
import type { RawEvent, TelemetrySource } from "./types";

export interface ScenarioFault {
  id: "schema-drift" | "casing-drift" | "collector-outage" | "alert-flood" | "false-success" | "soar-outage" | "none";
  fromDay: number;
}

export interface Scenario {
  id: string;
  title: string;
  description: string;
  /** simulated days of telemetry */
  days: number;
  faults: ScenarioFault[];
  injects: InjectSpec[];
}

export interface InjectSpec {
  day: number;
  minute: number;
  chain: "ato-chain" | "leaked-key" | "cloud-key-creation" | "obfuscated-ps" | "ransomware-campaign";
}

export const SOURCES: TelemetrySource[] = [
  { id: "idp-x", name: "Identity Provider (idp-x)", tier: 1, expectedRatePerMinute: 40, requiredFields: ["actor.user.name", "src_endpoint.ip"] },
  { id: "edr-y", name: "Endpoint Agent (edr-y)", tier: 1, expectedRatePerMinute: 60, requiredFields: ["actor.user.name", "command.line"] },
  { id: "netflow", name: "Network Sensor (netflow)", tier: 2, expectedRatePerMinute: 50, requiredFields: ["src_endpoint.ip"] },
  { id: "cloud-iam", name: "Cloud Audit (cloud-iam)", tier: 1, expectedRatePerMinute: 10, requiredFields: ["actor.user.name"] },
];

const USERS = ["j.tan", "a.raman", "m.chen", "svc-deploy", "svc-backup", "s.lim"];
const INTERNAL_IPS = ["10.40.12.51", "10.40.12.77", "10.40.14.20", "10.40.15.88"];
const NORMAL_GEOS = ["SG", "MY", "AU"];

let seed = 42;
function rnd(): number {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
}

export function resetSimulatorSeed(newSeed = 42): void {
  seed = newSeed;
}

function minuteOfDay(day: number, minute: number): number {
  // simulated clock anchored to a fixed epoch so runs are reproducible
  return 1771840000000 + day * 86_400_000 + minute * 60_000;
}

function authEvent(day: number, minute: number, opts: Partial<{ user: string; ip: string; geo: string; result: string; mfaChange: boolean; dormant: boolean; vendor: string }> = {}): RawEvent {
  const o = opts;
  const fields: Record<string, string | number | boolean> = {
    EventType: "auth.login",
    User: o.user ?? USERS[Math.floor(rnd() * USERS.length)],
    SrcAddr: o.ip ?? INTERNAL_IPS[Math.floor(rnd() * INTERNAL_IPS.length)],
    Geo: o.geo ?? NORMAL_GEOS[Math.floor(rnd() * NORMAL_GEOS.length)],
    Result: o.result ?? "SUCCESS",
    Service: "vpn-gw-01",
    Severity: "low",
  };
  if (o.mfaChange) fields.MFAMethodChanged = true;
  if (o.dormant) fields.DormantAccount = true;
  return { vendor: o.vendor ?? "IdenX", product: o.vendor === "IdenX-v2" ? "idp-x" : "idp-x", time: minuteOfDay(day, minute), fields };
}

function procEvent(day: number, minute: number, opts: Partial<{ user: string; cmd: string; proc: string; host: string; vendor: string }> = {}): RawEvent {
  const o = opts ?? {};
  return {
    vendor: o.vendor ?? "SentinelOne-ish",
    product: "edr-y",
    time: minuteOfDay(day, minute),
    fields: {
      EventType: "process.create",
      User: o.user ?? "svc-deploy",
      CommandLine: o.cmd ?? "C:\\tools\\deploy.exe --apply",
      ProcessName: o.proc ?? "deploy.exe",
      Host: o.host ?? "WKS-4411",
      Severity: "low",
    },
  };
}

function netEvent(day: number, minute: number, opts: Partial<{ src: string; dst: string; port: number; domain: string }> = {}): RawEvent {
  const o = opts ?? {};
  return {
    vendor: "Corelight-ish",
    product: "netflow",
    time: minuteOfDay(day, minute),
    fields: {
      EventType: "net.conn",
      SrcAddr: o.src ?? INTERNAL_IPS[Math.floor(rnd() * INTERNAL_IPS.length)],
      DstAddr: o.dst ?? "198.51.100.23",
      DstPort: o.port ?? 443,
      Domain: o.domain ?? "cdn.example-assets.com",
      Severity: "low",
    },
  };
}

function cloudEvent(day: number, minute: number, opts: Partial<{ user: string; action: string; severity: string; account: string }> = {}): RawEvent {
  const o = opts ?? {};
  return {
    vendor: "CloudAudit",
    product: "cloud-iam",
    time: minuteOfDay(day, minute),
    fields: {
      EventType: "cloud.api.call",
      User: o.user ?? "svc-deploy",
      Action: o.action ?? "ListBuckets",
      AccountUid: o.account ?? "acct-9912",
      Result: "SUCCESS",
      Severity: o.severity ?? "low",
    },
  };
}

function benignBaseline(day: number): RawEvent[] {
  const events: RawEvent[] = [];
  for (let minute = 0; minute < 480; minute += 3) {
    if (rnd() < 0.25) events.push(authEvent(day, minute));
    if (rnd() < 0.3) events.push(procEvent(day, minute));
    if (rnd() < 0.25) events.push(netEvent(day, minute));
    if (rnd() < 0.08) events.push(cloudEvent(day, minute, { action: rnd() < 0.5 ? "ListBuckets" : "GetRolePolicy" }));
  }
  return events;
}

function injectChain(chain: InjectSpec["chain"], day: number, minute: number): RawEvent[] {
  switch (chain) {
    case "ato-chain":
      return [
        authEvent(day, minute, { user: "j.tan", ip: "203.0.113.77", geo: "NL", result: "SUCCESS" }),
        authEvent(day, minute + 1, { user: "j.tan", ip: "203.0.113.77", mfaChange: true, result: "SUCCESS" }),
        authEvent(day, minute + 2, { user: "svc-backup", ip: "203.0.113.77", dormant: true, result: "SUCCESS" }),
        cloudEvent(day, minute + 4, { user: "svc-backup", action: "CreateAccessKey", severity: "high" }),
        netEvent(day, minute + 6, { dst: "198.51.100.23", domain: "api.exfil-example.net" }),
      ];
    case "leaked-key":
      return [
        cloudEvent(day, minute, { user: "svc-deploy", action: "GetSecretValue", severity: "medium" }),
        netEvent(day, minute + 2, { dst: "198.51.100.77", port: 8443 }),
        cloudEvent(day, minute + 3, { user: "svc-deploy", action: "ListS3Buckets", severity: "medium" }),
        cloudEvent(day, minute + 5, { user: "svc-deploy", action: "DownloadObject", severity: "high" }),
      ];
    case "cloud-key-creation":
      return [cloudEvent(day, minute, { user: "svc-deploy", action: "CreateAccessKey", severity: "high" }), cloudEvent(day, minute + 1, { user: "svc-deploy", action: "AttachRolePolicy", severity: "high" })];
    case "obfuscated-ps":
      return [
        procEvent(day, minute, { user: "a.raman", cmd: "powershell.exe -enc SQBFAFgAIAAoAE4AZQB3...", proc: "powershell.exe", host: "WKS-2210" }),
        netEvent(day, minute + 2, { dst: "198.51.100.99", domain: "t1.example-cdn.net" }),
      ];
    case "ransomware-campaign":
      return [
        procEvent(day, minute, { user: "m.chen", cmd: "cmd.exe /c vssadmin delete shadows /all", proc: "vssadmin.exe", host: "WKS-7742" }),
        procEvent(day, minute + 1, { user: "m.chen", cmd: "encrypt.exe --path \\\\fs01\\share", proc: "encrypt.exe", host: "WKS-7742" }),
        procEvent(day, minute + 2, { user: "m.chen", cmd: "net use \\\\fs02\\share /user:backup", proc: "net.exe", host: "WKS-7742" }),
        authEvent(day, minute + 3, { user: "m.chen", ip: "10.40.12.77", result: "SUCCESS" }),
        procEvent(day, minute + 4, { user: "m.chen", cmd: "encrypt.exe --path \\\\fs02\\share", proc: "encrypt.exe", host: "WKS-8811" }),
      ];
    default:
      return [];
  }
}

/** Apply fault transformations to a day's telemetry (in place). */
function applyFaultsInPlace(events: RawEvent[], day: number, faults: ScenarioFault[]): void {
  const dayStart = minuteOfDay(day, 0);
  const dayEnd = minuteOfDay(day + 1, 0);
  for (const fault of faults) {
    if (day < fault.fromDay) continue;
    if (fault.id === "schema-drift") {
      // idp-x renames SrcAddr -> sourceAddress (Trap Lab M3); new name is NOT in the alias list
      for (const e of events) {
        if (e.time >= dayStart && e.time < dayEnd && e.product === "idp-x" && "SrcAddr" in e.fields) {
          e.fields.sourceAddress = e.fields.SrcAddr;
          delete e.fields.SrcAddr;
        }
      }
    }
    if (fault.id === "casing-drift") {
      // edr-y upper-cases CommandLine values (Trap Lab M5)
      for (const e of events) {
        if (e.time >= dayStart && e.time < dayEnd && e.product === "edr-y" && "CommandLine" in e.fields) {
          e.fields.CommandLine = String(e.fields.CommandLine).toUpperCase();
        }
      }
    }
    if (fault.id === "collector-outage" && day === fault.fromDay) {
      // idp-x produces nothing for the outage window (minutes 0..120)
      const cutoff = dayStart + 120 * 60_000;
      for (let i = events.length - 1; i >= 0; i--) {
        if (events[i].product === "idp-x" && events[i].time >= dayStart && events[i].time < cutoff) events.splice(i, 1);
      }
    }
    if (fault.id === "alert-flood") {
      // a misconfigured dev app floods low-value debug events (60/min sustained)
      for (let minute = 0; minute < 480; minute += 1) {
        for (let n = 0; n < 60; n += 1) {
          events.push({
            vendor: "DevApp",
            product: "netflow",
            time: minuteOfDay(day, minute) + n * 900,
            fields: { EventType: "net.conn", SrcAddr: "10.99.0.1", DstAddr: "10.99.0.2", DstPort: 8080, Domain: "dev-noise.internal", Severity: "low" },
          });
        }
      }
      events.sort((a, b) => a.time - b.time);
    }
    if (fault.id === "false-success" || fault.id === "soar-outage") {
      // modeled at the control-plane layer (see runPlaybook options)
      continue;
    }
  }
}

/** Generate the full raw telemetry for a scenario. */
export function generateScenario(scenario: Scenario): RawEvent[] {
  resetSimulatorSeed(42 + scenario.id.length);
  const events: RawEvent[] = [];
  for (let day = 0; day < scenario.days; day++) {
    events.push(...benignBaseline(day));
    for (const inject of scenario.injects) {
      if (inject.day === day) events.push(...injectChain(inject.chain, day, inject.minute));
    }
    applyFaultsInPlace(events, day, scenario.faults);
  }
  return events.sort((a, b) => a.time - b.time);
}

export const BUNDLED_SCENARIOS: Scenario[] = [
  { id: "benign-day", title: "Benign Day", description: "Two days of normal activity — the baseline every engine must not alarm on.", days: 2, faults: [], injects: [] },
  {
    id: "leaked-key",
    title: "Leaked Deployment Key",
    description: "svc-deploy fetches a secret, contacts an unusual endpoint, lists and downloads objects.",
    days: 2,
    faults: [],
    injects: [{ day: 1, minute: 300, chain: "leaked-key" }],
  },
  {
    id: "ato-chain",
    title: "Account Takeover Chain",
    description: "Unusual-geo login, MFA change, dormant privileged account, new cloud API key, egress to rare domain.",
    days: 2,
    faults: [],
    injects: [{ day: 1, minute: 240, chain: "ato-chain" }],
  },
  { id: "obfuscated-ps", title: "Obfuscated PowerShell", description: "Encoded PowerShell on a workstation plus beacon to a rare domain.", days: 2, faults: [], injects: [{ day: 1, minute: 360, chain: "obfuscated-ps" }] },
  {
    id: "ransomware-campaign",
    title: "Ransomware Campaign",
    description: "Shadow-copy deletion, share enumeration, encryption on two hosts.",
    days: 2,
    faults: [],
    injects: [{ day: 1, minute: 200, chain: "ransomware-campaign" }],
  },
  { id: "cloud-key-creation", title: "Cloud Key Creation", description: "New API key and privilege policy attached to a service identity.", days: 2, faults: [], injects: [{ day: 1, minute: 180, chain: "cloud-key-creation" }] },
  { id: "schema-drift", title: "Fault: Schema Drift", description: "idp-x renames SrcAddr from day 1 — watch required-field completeness collapse while parser errors stay flat.", days: 3, faults: [{ id: "schema-drift", fromDay: 1 }], injects: [] },
  { id: "casing-drift", title: "Fault: Value-Shape Drift", description: "edr-y upper-cases command lines from day 1 — case-sensitive rules go quiet.", days: 3, faults: [{ id: "casing-drift", fromDay: 1 }], injects: [] },
  { id: "collector-outage", title: "Fault: Collector Outage", description: "idp-x goes dark for 2 hours on day 1 — telemetry health should fire.", days: 2, faults: [{ id: "collector-outage", fromDay: 1 }], injects: [] },
  { id: "alert-flood", title: "Fault: Alert Flood", description: "A dev app emits sustained noise from day 1 — defend with quotas and tiered lanes.", days: 3, faults: [{ id: "alert-flood", fromDay: 1 }], injects: [] },
  { id: "double-count", title: "Fault: Risk Double-Count", description: "Replays the ATO chain so every alert is counted as its own incident when dedupeCorrelated=false.", days: 2, faults: [], injects: [{ day: 1, minute: 240, chain: "ato-chain" }, { day: 1, minute: 250, chain: "ato-chain" }] },
];
