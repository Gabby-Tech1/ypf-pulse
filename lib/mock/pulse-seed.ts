/**
 * Demo data for YPF Pulse: a realistic Sunday evening. UMS has just gone
 * down, SMS credit is running low, the social stats job has missed its runs,
 * Studio's errors jumped after a release, and an overnight password-stuffing
 * attack was blocked automatically. Times are relative to "now".
 */
import type { Action, AdminAccount, Alert, Asset, BoardSummary, Deploy, Device, ErrorSeries, Expiry, FailedJob, Finding, Heartbeat, IntegrityCheck, Leaver, Maintenance, OnCallWeek, Policy, Provider, QueueStat, RestoreDrill, Rule, Runbook, Service, SlowEndpoint, StatusPost } from "../pulse/types"

export const SEED_VERSION = 4

export interface PulseSeed {
  version: number
  services: Service[]
  maintenance: Maintenance[]
  statusPosts: StatusPost[]
  providers: Provider[]
  expiries: Expiry[]
  heartbeats: Heartbeat[]
  queues: QueueStat[]
  failedJobs: FailedJob[]
  drills: RestoreDrill[]
  integrity: IntegrityCheck[]
  deploys: Deploy[]
  errors: ErrorSeries[]
  slow: SlowEndpoint[]
  assets: Asset[]
  findings: Finding[]
  rules: Rule[]
  alerts: Alert[]
  actions: Action[]
  policy: Policy
  devices: Device[]
  oncall: OnCallWeek[]
  runbooks: Runbook[]
  adminAccounts: AdminAccount[]
  leavers: Leaver[]
  summaries: BoardSummary[]
  counters: { finding: number; post: number }
}

const MIN = 60_000
const H = 3_600_000
const D = 86_400_000
const ago = (ms: number) => new Date(Date.now() - ms).toISOString()
const ahead = (ms: number) => new Date(Date.now() + ms).toISOString()
const day = (n: number) => new Date(Date.now() + n * D).toISOString().slice(0, 10)
/** A small deterministic wobble so charts look real but stay the same on every load. */
const wob = (i: number, k: number) => Math.round(Math.abs(Math.sin(i * 12.9898 + k * 78.233)) * 1000) / 1000

function latency(base: number, k: number, opts: { downFrom?: number; slowFrom?: number; slowBy?: number } = {}) {
  return Array.from({ length: 60 }, (_, i) => {
    if (opts.downFrom !== undefined && i >= opts.downFrom) return null
    const slow = opts.slowFrom !== undefined && i >= opts.slowFrom ? opts.slowBy ?? 2.5 : 1
    return Math.round(base * slow * (0.8 + wob(i, k) * 0.5))
  })
}
function days(k: number, dips: Record<number, number> = {}) {
  return Array.from({ length: 30 }, (_, i) => dips[i] ?? Math.min(100, 99.7 + wob(i, k) * 0.3))
}

export function makePulseSeed(): PulseSeed {
  const services: Service[] = [
    { id: "s-api", key: "api", name: "YPF API", app: "Platform", kind: "api", url: "https://api.ypfafrica.org", owner: "u-kojoa", criticality: "crown", p95TargetMs: 400, uptimeTarget: 99.9, runbook: "api-down", state: "up", since: ago(9 * D), latencyMs: 182, latency: latency(170, 1), days: days(1, { 17: 99.1 }), checks: [{ kind: "http", target: "/health", ok: true, detail: "200 in 182 ms" }, { kind: "deep", target: "/health/deep", ok: true, detail: "db ok · redis ok · jobs lag 4 s" }, { kind: "tls", target: "api.ypfafrica.org", ok: true, detail: "certificate valid for 28 days" }] },
    { id: "s-ums", key: "ums-web", name: "UMS", app: "UMS", kind: "web", url: "https://ums.ypfafrica.org", owner: "u-adwoa", criticality: "high", p95TargetMs: 1200, uptimeTarget: 99.5, runbook: "web-app-down", state: "down", since: ago(6 * MIN), latencyMs: 0, latency: latency(640, 2, { downFrom: 54 }), days: days(2, { 29: 99.6 }), checks: [{ kind: "http", target: "/", ok: false, detail: "502 Bad Gateway (2 checks in a row)" }, { kind: "tls", target: "ums.ypfafrica.org", ok: true, detail: "certificate valid for 28 days" }, { kind: "dns", target: "ums.ypfafrica.org", ok: true, detail: "resolves to the web server" }] },
    { id: "s-web", key: "website", name: "Public website", app: "Website", kind: "web", url: "https://ypfafrica.org", owner: "u-adwoa", criticality: "high", p95TargetMs: 1500, uptimeTarget: 99.5, runbook: "web-app-down", state: "up", since: ago(21 * D), latencyMs: 412, latency: latency(420, 3), days: days(3), checks: [{ kind: "http", target: "/", ok: true, detail: "200 in 412 ms" }, { kind: "tls", target: "ypfafrica.org", ok: true, detail: "certificate valid for 28 days" }] },
    { id: "s-fin", key: "finance-web", name: "Finance", app: "Finance", kind: "web", url: "https://finance.ypfafrica.org", owner: "u-kojoa", criticality: "crown", p95TargetMs: 1200, uptimeTarget: 99.9, runbook: "web-app-down", state: "up", since: ago(14 * D), latencyMs: 530, latency: latency(520, 4), days: days(4), checks: [{ kind: "http", target: "/login", ok: true, detail: "200 in 530 ms" }] },
    { id: "s-ppl", key: "people-web", name: "People", app: "People", kind: "web", url: "https://people.ypfafrica.org", owner: "u-adwoa", criticality: "crown", p95TargetMs: 1200, uptimeTarget: 99.9, runbook: "web-app-down", state: "up", since: ago(3 * D), latencyMs: 488, latency: latency(480, 5), days: days(5, { 26: 98.8 }), checks: [{ kind: "http", target: "/login", ok: true, detail: "200 in 488 ms" }] },
    { id: "s-std", key: "studio-web", name: "Studio", app: "Studio", kind: "web", url: "https://studio.ypfafrica.org", owner: "u-adwoa", criticality: "high", p95TargetMs: 1500, uptimeTarget: 99.5, runbook: "slow-after-release", state: "degraded", since: ago(52 * MIN), latencyMs: 2140, latency: latency(700, 6, { slowFrom: 8, slowBy: 3 }), days: days(6), checks: [{ kind: "http", target: "/login", ok: true, detail: "200 in 2,140 ms (target 1,500 ms)" }] },
    { id: "s-db", key: "postgres", name: "Database (Postgres)", app: "Platform", kind: "database", url: "internal", owner: "u-kojoa", criticality: "crown", p95TargetMs: 50, uptimeTarget: 99.95, runbook: "database", state: "up", since: ago(40 * D), latencyMs: 6, latency: latency(6, 7), days: days(7), checks: [{ kind: "deep", target: "SELECT 1", ok: true, detail: "6 ms · 38 of 100 connections · disk 61%" }] },
    { id: "s-redis", key: "redis", name: "Cache (Redis)", app: "Platform", kind: "cache", url: "internal", owner: "u-kojoa", criticality: "high", p95TargetMs: 10, uptimeTarget: 99.9, runbook: null, state: "up", since: ago(40 * D), latencyMs: 1, latency: latency(1, 8), days: days(8), checks: [{ kind: "deep", target: "PING", ok: true, detail: "1 ms · memory 34%" }] },
    { id: "s-jobs", key: "workers", name: "Background workers", app: "Platform", kind: "worker", url: "internal", owner: "u-kojoa", criticality: "high", p95TargetMs: 60_000, uptimeTarget: 99.5, runbook: "queue-backlog", state: "degraded", since: ago(35 * MIN), latencyMs: 0, latency: latency(30, 9), days: days(9), checks: [{ kind: "deep", target: "pg-boss", ok: true, detail: "studio-render backlog: 34 jobs, oldest 18 min" }] },
    { id: "s-status", key: "status", name: "Status page", app: "Pulse", kind: "status", url: "https://status.ypfafrica.org", owner: "u-yawb", criticality: "medium", p95TargetMs: 800, uptimeTarget: 99.9, runbook: null, state: "up", since: ago(60 * D), latencyMs: 140, latency: latency(140, 10), days: days(10), checks: [{ kind: "http", target: "/", ok: true, detail: "200 in 140 ms" }] },
  ]

  const smsUse = [228, 241, 265, 190, 120, 305, 290, 276, 251, 299, 312, 140, 96, 280]
  const providers: Provider[] = [
    { id: "p-sms", kind: "sms", name: "SMS gateway", unit: "messages", balance: 1600, limit: null, hasApi: true, warnDays: 7, criticalDays: 2, dailyUse: smsUse, mode: "balance", readAt: ago(14 * MIN), extra: { "Used for": "Sign-in codes, payslip and leave alerts", "Failed today": 3 }, topups: [{ at: ago(26 * D), amount: "GHS 600.00", units: 6000, by: "u-yawb" }] },
    { id: "p-email", kind: "email", name: "Email (SMTP relay)", unit: "emails a day", balance: 1240, limit: 5000, hasApi: true, warnDays: 0, criticalDays: 0, dailyUse: [1010, 1100, 980, 1205, 1330, 640, 410, 1190, 1250, 1180, 1300, 700, 380, 1240], mode: "quota", readAt: ago(9 * MIN), extra: { "Bounce rate": "2.1%", "Spam complaints": "0.02%", "Failed today": 11 }, topups: [] },
    { id: "p-paystack", kind: "paystack", name: "Paystack transfer balance", unit: "GHS", balance: 18450, limit: null, hasApi: true, warnDays: 3, criticalDays: 1, dailyUse: [0, 2100, 0, 4300, 0, 0, 0, 1800, 0, 3200, 0, 0, 0, 0], mode: "balance", readAt: ago(41 * MIN), extra: { "Next payroll": `${day(5)} · about GHS 96,400`, "Webhook failures (7 days)": 2, "Payouts pending": 0 }, topups: [] },
    { id: "p-ai-fin", kind: "ai", name: "AI spend · Finance", unit: "GHS", balance: 820.4, limit: 2000, hasApi: true, warnDays: 0, criticalDays: 0, dailyUse: [40, 52, 61, 38, 20, 66, 72, 58, 49, 63, 70, 22, 15, 60], mode: "spend", readAt: ago(5 * MIN), extra: { "Cap set in": "Finance → Settings" }, topups: [] },
    { id: "p-ai-ppl", kind: "ai", name: "AI spend · People", unit: "GHS", balance: 410.1, limit: 1500, hasApi: true, warnDays: 0, criticalDays: 0, dailyUse: [21, 30, 26, 18, 9, 33, 35, 29, 24, 31, 36, 10, 7, 28], mode: "spend", readAt: ago(5 * MIN), extra: { "Cap set in": "People → Settings" }, topups: [] },
    { id: "p-ai-std", kind: "ai", name: "AI spend · Studio", unit: "GHS", balance: 1132.3, limit: 1500, hasApi: true, warnDays: 0, criticalDays: 0, dailyUse: [48, 61, 72, 55, 30, 88, 90, 74, 66, 81, 95, 41, 25, 79], mode: "spend", readAt: ago(5 * MIN), extra: { "Cap set in": "Studio → Settings → AI budget" }, topups: [] },
    { id: "p-blob", kind: "storage", name: "File storage (Azure Blob)", unit: "GB", balance: 182.6, limit: 250, hasApi: true, warnDays: 30, criticalDays: 7, dailyUse: [1.1, 1.4, 1.2, 0.9, 0.4, 2.8, 1.6, 1.3, 1.1, 1.5, 1.9, 0.6, 0.3, 1.2], mode: "spend", readAt: ago(6 * H), extra: { "Biggest": "Studio media 121 GB", "Docs": "Finance and People 38 GB" }, topups: [] },
    { id: "p-cloud", kind: "cloud", name: "Cloud cost this month", unit: "GHS", balance: 3950, limit: 5000, hasApi: true, warnDays: 0, criticalDays: 0, dailyUse: [180, 176, 190, 185, 172, 210, 205, 188, 191, 196, 230, 183, 175, 199], mode: "spend", readAt: ago(6 * H), extra: { "Budget": "GHS 5,000 a month" }, topups: [] },
  ]

  const expiries: Expiry[] = [
    { id: "x-1", kind: "certificate", name: "*.ypfafrica.org SSL certificate", owner: "u-kojoa", expiresAt: ahead(28 * D), source: "auto", link: null, note: "Auto-renew is set up; Pulse checks it renewed" },
    { id: "x-2", kind: "oauth_token", name: "Studio · TikTok connection", owner: "u-adwoa", expiresAt: ahead(6 * D), source: "auto", link: "https://studio.ypfafrica.org/settings?tab=accounts", note: "The comms lead reconnects it in Studio" },
    { id: "x-3", kind: "api_key", name: "Paystack live secret key (rotate by)", owner: "u-yawb", expiresAt: ahead(12 * D), source: "manual", link: null, note: "90-day rotation policy" },
    { id: "x-4", kind: "oauth_token", name: "Studio · Meta (Instagram, Facebook) long-lived token", owner: "u-adwoa", expiresAt: ahead(45 * D), source: "auto", link: null, note: "" },
    { id: "x-5", kind: "api_key", name: "Azure storage account key (rotate by)", owner: "u-kojoa", expiresAt: ahead(81 * D), source: "manual", link: null, note: "" },
    { id: "x-6", kind: "domain", name: "ypfafrica.org domain", owner: "u-yawb", expiresAt: ahead(131 * D), source: "auto", link: null, note: "Registrar auto-renew on" },
    { id: "x-7", kind: "contract", name: "SMS gateway contract", owner: "u-yawb", expiresAt: ahead(3 * D), source: "manual", link: null, note: "Renew or compare providers" },
    { id: "x-8", kind: "api_key", name: "Sentry auth token", owner: "u-kojoa", expiresAt: ahead(160 * D), source: "manual", link: null, note: "" },
  ]

  const at = (h: number, m: number, back = 0) => { const d = new Date(Date.now() - back * D); d.setHours(h, m, 0, 0); if (d.getTime() > Date.now()) d.setTime(d.getTime() - D); return d.toISOString() }
  const heartbeats: Heartbeat[] = [
    { id: "h-backup", key: "db-backup", name: "Nightly database backup", schedule: "Every day at 02:30", everyMin: 1440, graceMin: 60, lastAt: at(2, 34), owner: "u-kojoa", kind: "backup", data: { Size: "4.8 GB", Where: "Azure (separate account), 35-day retention", Checksum: "sha256 9f2c…a1" } },
    { id: "h-blob", key: "blob-backup", name: "Weekly file storage copy", schedule: "Sundays at 03:00", everyMin: 10080, graceMin: 120, lastAt: at(3, 41), owner: "u-kojoa", kind: "backup", data: { Size: "182 GB", Where: "Azure cool tier, other region" } },
    { id: "h-social", key: "studio-social-stats", name: "Studio social stats sync", schedule: "Every hour", everyMin: 60, graceMin: 30, lastAt: ago(3 * H + 12 * MIN), owner: "u-adwoa", kind: "job", data: { Last: "Instagram ok, TikTok failed: token expired" } },
    { id: "h-remind", key: "reminders", name: "Reminders and notifications", schedule: "Every 15 minutes", everyMin: 15, graceMin: 10, lastAt: ago(6 * MIN), owner: "u-kojoa", kind: "job", data: {} },
    { id: "h-scans", key: "pulse-scans", name: "Nightly security scans", schedule: "Every day at 01:00", everyMin: 1440, graceMin: 120, lastAt: at(1, 22), owner: "u-efe", kind: "job", data: { Targets: "9 domains, 6 repos" } },
    { id: "h-payroll", key: "payroll-prep", name: "Payroll preparation", schedule: "25th of each month", everyMin: 43200, graceMin: 240, lastAt: ago(28 * D), owner: "u-kojoa", kind: "job", data: { Last: "October run prepared" } },
    { id: "h-audit", key: "audit-chain", name: "Audit chain verification", schedule: "Every day at 04:00", everyMin: 1440, graceMin: 60, lastAt: at(4, 2), owner: "u-efe", kind: "job", data: {} },
  ]
  const queues: QueueStat[] = [
    { name: "notifications", module: "core", waiting: 2, active: 1, failed: 0, oldestSec: 3 },
    { name: "emails", module: "core", waiting: 6, active: 2, failed: 4, oldestSec: 21 },
    { name: "studio-render", module: "studio", waiting: 34, active: 2, failed: 3, oldestSec: 1080 },
    { name: "finance-posting", module: "finance", waiting: 0, active: 0, failed: 0, oldestSec: 0 },
    { name: "payroll", module: "hr", waiting: 0, active: 0, failed: 0, oldestSec: 0 },
    { name: "pulse-ingest", module: "pulse", waiting: 1, active: 1, failed: 0, oldestSec: 2 },
  ]
  const failedJobs: FailedJob[] = [
    { id: "j-1", queue: "studio-render", name: "Render video vp-summit (1080×1920)", error: "ffmpeg exited 137: out of memory", at: ago(48 * MIN), attempts: 3, safeRetry: true },
    { id: "j-2", queue: "studio-render", name: "Render video vp-shs-recap", error: "ffmpeg exited 137: out of memory", at: ago(41 * MIN), attempts: 3, safeRetry: true },
    { id: "j-3", queue: "emails", name: "Payslip email to e-11", error: "550 mailbox unavailable", at: ago(5 * H), attempts: 5, safeRetry: false },
    { id: "j-4", queue: "studio-render", name: "Render design export", error: "timeout after 120 s", at: ago(2 * H), attempts: 3, safeRetry: true },
  ]
  const drills: RestoreDrill[] = [{ id: "d-1", at: ago(100 * D), by: "u-kojoa", minutes: 38, ok: true, note: "Restored to a scratch server; row counts matched" }]
  const integrity: IntegrityCheck[] = [
    { id: "i-1", name: "Audit log hash chain", at: at(4, 2), ok: true, detail: "41,208 entries, unbroken" },
    { id: "i-2", name: "Finance trial balance", at: at(4, 5), ok: true, detail: "Debits = credits (GHS 4,218,330.12)" },
    { id: "i-3", name: "Payroll totals vs. ledger", at: at(4, 7), ok: true, detail: "October payroll matches journal FIN-JNL-0412" },
  ]

  const deploys: Deploy[] = [
    { id: "dp-1", app: "Studio", version: "studio@2fc4d94", commit: "2fc4d94", actor: "u-adwoa", at: ago(58 * MIN), note: "Studio is for the media team" },
    { id: "dp-2", app: "People", version: "people@2cb56eb", commit: "2cb56eb", actor: "u-adwoa", at: ago(3 * H), note: "Media requests inside People" },
    { id: "dp-3", app: "Finance", version: "finance@b12b4be", commit: "b12b4be", actor: "u-kojoa", at: ago(3 * H + 10 * MIN), note: "Media requests; switcher shows only your apps" },
    { id: "dp-4", app: "Platform", version: "api@4ada184", commit: "4ada184", actor: "u-kojoa", at: ago(26 * H), note: "Supplier payments (Finance slice 4b)" },
    { id: "dp-5", app: "UMS", version: "ums@20da62c", commit: "20da62c", actor: "u-adwoa", at: ago(29 * H), note: "Remove Request media link" },
    { id: "dp-6", app: "Website", version: "web@8c1e0aa", commit: "8c1e0aa", actor: "u-adwoa", at: ago(3 * D), note: "Volunteer page copy" },
  ]
  const series = (base: number, k: number, spikeFrom?: number, spike = 6) => Array.from({ length: 48 }, (_, i) => Math.round(base * (0.5 + wob(i, k)) * (spikeFrom !== undefined && i >= spikeFrom ? spike : 1)))
  const errors: ErrorSeries[] = [
    { app: "Platform", hourly: series(3, 11) }, { app: "Finance", hourly: series(1, 12) }, { app: "People", hourly: series(2, 13) },
    { app: "Studio", hourly: series(2, 14, 47, 9) }, { app: "UMS", hourly: series(1, 15, 47, 12) }, { app: "Website", hourly: series(0.5, 16) },
  ]
  const slow: SlowEndpoint[] = [
    { app: "Studio", route: "GET /videos/[id]", p95: 2140, prev: 690 },
    { app: "Platform", route: "POST /api/v1/finance/payments/batches", p95: 820, prev: 760 },
    { app: "People", route: "GET /payroll/[id]", p95: 1310, prev: 1180 },
    { app: "Platform", route: "GET /api/v1/core/audit", p95: 640, prev: 910 },
    { app: "UMS", route: "GET /dashboard/directory", p95: 1580, prev: 1490 },
  ]

  const assets: Asset[] = [
    { id: "a-be", type: "repo", name: "ypf-backend", owner: "u-kojoa", criticality: "crown", dataHeld: ["money", "staff PII", "children"], exposure: "internal", verifiedAt: ago(30 * D), verifyMethod: "github_app" },
    { id: "a-ums", type: "repo", name: "ypf-ums", owner: "u-adwoa", criticality: "high", dataHeld: ["member PII"], exposure: "internal", verifiedAt: ago(30 * D), verifyMethod: "github_app" },
    { id: "a-web", type: "repo", name: "ypf-africa (website)", owner: "u-adwoa", criticality: "medium", dataHeld: [], exposure: "internal", verifiedAt: ago(30 * D), verifyMethod: "github_app" },
    { id: "a-fin", type: "repo", name: "ypf-finance", owner: "u-kojoa", criticality: "crown", dataHeld: ["money"], exposure: "internal", verifiedAt: ago(30 * D), verifyMethod: "github_app" },
    { id: "a-ppl", type: "repo", name: "ypf-people", owner: "u-adwoa", criticality: "crown", dataHeld: ["staff PII", "salaries"], exposure: "internal", verifiedAt: ago(30 * D), verifyMethod: "github_app" },
    { id: "a-std", type: "repo", name: "ypf-studio", owner: "u-adwoa", criticality: "high", dataHeld: ["children"], exposure: "internal", verifiedAt: ago(30 * D), verifyMethod: "github_app" },
    { id: "a-dom", type: "domain", name: "ypfafrica.org (+ subdomains)", owner: "u-yawb", criticality: "crown", dataHeld: [], exposure: "internet", verifiedAt: ago(30 * D), verifyMethod: "dns_txt" },
    { id: "a-api", type: "host", name: "api.ypfafrica.org", owner: "u-kojoa", criticality: "crown", dataHeld: ["money", "staff PII", "children"], exposure: "internet", verifiedAt: ago(30 * D), verifyMethod: "well_known" },
    { id: "a-blob", type: "cloud", name: "Azure storage account (media, docs)", owner: "u-kojoa", criticality: "crown", dataHeld: ["children", "staff PII"], exposure: "internet", verifiedAt: ago(30 * D), verifyMethod: "manual" },
    { id: "a-pay", type: "third_party", name: "Paystack", owner: "u-yawb", criticality: "crown", dataHeld: ["money"], exposure: "internet", verifiedAt: null, verifyMethod: null },
    { id: "a-new", type: "domain", name: "pulse.ypfafrica.org", owner: "u-yawb", criticality: "high", dataHeld: [], exposure: "internet", verifiedAt: null, verifyMethod: null },
  ]

  const f = (n: number, x: Omit<Finding, "id" | "ref" | "events" | "regressions" | "issue" | "risk"> & Partial<Pick<Finding, "events" | "regressions" | "issue" | "risk">>): Finding => ({ id: `f-${n}`, ref: `PUL-${String(n).padStart(3, "0")}`, events: [{ at: x.firstSeen, by: "system", text: `Found by ${x.sources.join(" and ")}` }], regressions: 0, issue: null, risk: null, ...x })
  const findings: Finding[] = [
    f(1, { title: "Paystack test secret key in git history", kind: "secret", severity: "critical", severityReason: "Secret in a repo; payment provider", status: "open", sources: ["gitleaks", "GitHub secret scanning"], assetId: "a-fin", location: "ypf-finance · .env.local.example:7 · commit 9ab31c0 (2025)", cve: [], cwe: ["CWE-798"], owner: "u-kojoa", dueAt: ahead(1 * D), firstSeen: ago(1 * D), lastSeen: ago(2 * H), impact: "Anyone who can read the repo could use this key against Paystack's test environment. It's a test key, so no real money can move, but it shows a habit that could leak a live key next time.", fix: "1. Roll the test key in Paystack → Settings → API keys.\n2. Put the new key in the secret store, not in example files.\n3. Tick \"rotated\" here; the next scan of the default branch closes it.\n4. Optional: remove it from history with git filter-repo." }),
    f(2, { title: "multer 1.4.5: denial of service through crafted uploads", kind: "dependency", severity: "high", severityReason: "CVSS 7.5 · internet-facing · upload route handles staff documents", status: "open", sources: ["OSV-Scanner", "Dependabot"], assetId: "a-be", location: "ypf-backend · package.json · multer@1.4.5-lts.1", cve: ["CVE-2025-47935"], cwe: ["CWE-401"], owner: "u-kojoa", dueAt: ahead(5 * D), firstSeen: ago(2 * D), lastSeen: ago(2 * H), impact: "An attacker could send a malformed upload that leaks memory until the API restarts. Finance receipts, People documents and Studio uploads all use this route.", fix: "Upgrade to multer 2.x. The only change we need is in `fileFilter`'s callback signature in `configs/fs/upload.ts`. Draft PR text: \"Upgrade multer to 2.0.2 (CVE-2025-47935); adjust fileFilter callback.\"" }),
    f(3, { title: "Route reads a payslip without the policy check", kind: "code", severity: "high", severityReason: "Possible IDOR on salary data (Semgrep custom rule)", status: "in_progress", sources: ["Semgrep (YPF rules)"], assetId: "a-be", location: "ypf-backend · modules/hr/api/v1/payslips.ts:41", cve: [], cwe: ["CWE-639"], owner: "u-kojoa", dueAt: ahead(4 * D), firstSeen: ago(3 * D), lastSeen: ago(2 * H), issue: 212, impact: "If the ID in the URL isn't checked against the signed-in person, one employee could read another's payslip by changing the number.", fix: "Call `policy.require(actor, \"hr.payslip.read\", { employeeId })` before loading; add a test that another employee gets 403." }),
    f(4, { title: "HSTS header missing on studio.ypfafrica.org", kind: "surface", severity: "medium", severityReason: "Internet-facing; login pages", status: "open", sources: ["Pulse external scan"], assetId: "a-dom", location: "https://studio.ypfafrica.org", cve: [], cwe: ["CWE-319"], owner: "u-adwoa", dueAt: ahead(24 * D), firstSeen: ago(6 * D), lastSeen: ago(17 * H), impact: "Without HSTS, someone on the same Wi-Fi could try to downgrade a first visit to plain HTTP.", fix: "Add `Strict-Transport-Security: max-age=31536000; includeSubDomains` in Studio's next.config headers (the other apps already send it)." }),
    f(5, { title: "DMARC policy is p=none for ypfafrica.org", kind: "email", severity: "medium", severityReason: "Finance and People send from this domain; spoofing risk", status: "open", sources: ["Pulse email check"], assetId: "a-dom", location: "_dmarc.ypfafrica.org TXT", cve: [], cwe: [], owner: "u-yawb", dueAt: ahead(20 * D), firstSeen: ago(10 * D), lastSeen: ago(17 * H), impact: "Fake emails pretending to be from @ypfafrica.org (\"new bank details\", \"urgent payment\") aren't rejected by receivers.", fix: "Check DMARC reports for 2 weeks, then move to `p=quarantine; pct=25`, then 100, then `reject`." }),
    f(6, { title: "next 15.1: middleware authorisation bypass", kind: "dependency", severity: "high", severityReason: "CVSS 9.1 lowered: UMS doesn't rely on middleware for auth", status: "fixed_pending_verify", sources: ["Dependabot"], assetId: "a-ums", location: "ypf-ums · package.json · next@15.1.0", cve: ["CVE-2025-29927"], cwe: ["CWE-285"], owner: "u-adwoa", dueAt: ahead(2 * D), firstSeen: ago(5 * D), lastSeen: ago(1 * D), issue: 88, impact: "Requests with a special header could skip Next.js middleware. UMS checks access in the API too, which limits the damage.", fix: "Upgrade to next 15.2.3 or later; PR #91 does it." }),
    f(7, { title: "GitHub Action not pinned to a commit", kind: "config", severity: "low", severityReason: "Supply chain; CI only", status: "open", sources: ["zizmor"], assetId: "a-be", location: "ypf-backend · .github/workflows/ci.yml:18 · actions/setup-node@v4", cve: [], cwe: ["CWE-829"], owner: "u-kojoa", dueAt: ahead(80 * D), firstSeen: ago(10 * D), lastSeen: ago(2 * H), impact: "If the action's tag were hijacked, our CI could run someone else's code with repo access.", fix: "Pin to the full commit SHA: `actions/setup-node@<sha> # v4`. Dependabot can keep pins updated." }),
    f(8, { title: "Public listing allowed on the 'public-assets' container", kind: "config", severity: "medium", severityReason: "Anyone can list files; container is meant to be public", status: "risk_accepted", sources: ["Azure Defender"], assetId: "a-blob", location: "Azure · ypfstorage/public-assets", cve: [], cwe: ["CWE-284"], owner: "u-kojoa", dueAt: ahead(30 * D), firstSeen: ago(40 * D), lastSeen: ago(6 * H), risk: { reason: "Holds only website images that are already public", control: "Upload pipeline blocks anything with faces or documents from this container", expiresAt: ahead(140 * D), approvedBy: "u-yawb" }, impact: "Anyone can list the container's files.", fix: "Turn off anonymous listing while keeping blob read, or move images behind the CDN." }),
    f(9, { title: "Password reset has no per-account rate limit", kind: "manual", severity: "high", severityReason: "2025 external pen test, finding 3", status: "in_progress", sources: ["Pen test 2025"], assetId: "a-api", location: "POST /api/v1/core/auth/password-reset", cve: [], cwe: ["CWE-307"], owner: "u-kojoa", dueAt: ahead(3 * D), firstSeen: ago(4 * D), lastSeen: ago(4 * D), impact: "Someone could flood a staff member's inbox with reset emails and use up our email quota.", fix: "Limit to 3 requests per account per hour and 20 per IP per hour (Redis counters, same as sign-in)." }),
    f(10, { title: "lodash 4.17.20: prototype pollution", kind: "dependency", severity: "medium", severityReason: "Reachable only from admin import", status: "closed", sources: ["OSV-Scanner"], assetId: "a-ppl", location: "ypf-people · lodash@4.17.20", cve: ["CVE-2021-23337"], cwe: ["CWE-1321"], owner: "u-adwoa", dueAt: ago(2 * D), firstSeen: ago(20 * D), lastSeen: ago(6 * D), impact: "Malicious input could change object prototypes in the CSV import.", fix: "Upgrade to 4.17.21.", events: [{ at: ago(20 * D), by: "system", text: "Found by OSV-Scanner" }, { at: ago(7 * D), by: "u-adwoa", text: "Marked fixed (PR #57)" }, { at: ago(6 * D), by: "system", text: "Verify scan clean: closed, 14 days, within deadline" }] }),
    f(11, { title: "Redis port reachable from the internet", kind: "surface", severity: "critical", severityReason: "Open port on the API host", status: "closed", sources: ["Pulse external scan"], assetId: "a-api", location: "api.ypfafrica.org:6379", cve: [], cwe: ["CWE-668"], owner: "u-kojoa", dueAt: ago(28 * D), firstSeen: ago(30 * D), lastSeen: ago(29 * D), impact: "Anyone could connect to the cache.", fix: "Firewall rule allowing only the API host.", events: [{ at: ago(30 * D), by: "system", text: "Found by Pulse external scan" }, { at: ago(29 * D), by: "u-kojoa", text: "Firewall rule added" }, { at: ago(29 * D), by: "system", text: "Verify scan clean: closed in 1 day" }] }),
    f(12, { title: "X-Powered-By header reveals the framework", kind: "surface", severity: "low", severityReason: "Information only", status: "false_positive", sources: ["Nuclei"], assetId: "a-dom", location: "https://ypfafrica.org", cve: [], cwe: ["CWE-200"], owner: "u-adwoa", dueAt: ahead(60 * D), firstSeen: ago(12 * D), lastSeen: ago(12 * D), impact: "Tells attackers which framework we use.", fix: "Remove the header.", events: [{ at: ago(12 * D), by: "system", text: "Found by Nuclei" }, { at: ago(11 * D), by: "u-efe", text: "False positive: the header comes from the CDN's error page, not our server" }] }),
    f(13, { title: "TLS 1.0 still accepted by the mail server", kind: "surface", severity: "medium", severityReason: "Old protocol on an internet-facing host", status: "open", sources: ["testssl.sh"], assetId: "a-dom", location: "mail.ypfafrica.org:587", cve: [], cwe: ["CWE-327"], owner: "u-yawb", dueAt: ago(2 * D), firstSeen: ago(32 * D), lastSeen: ago(17 * H), impact: "Old encryption that can be broken by a well-placed attacker.", fix: "Disable TLS 1.0 and 1.1 in the mail relay's settings." }),
    f(14, { title: "axios 1.6: SSRF through absolute URLs", kind: "dependency", severity: "medium", severityReason: "Website server only calls fixed URLs", status: "open", sources: ["OSV-Scanner", "Dependabot"], assetId: "a-web", location: "ypf-africa · axios@1.6.8", cve: ["CVE-2025-27152"], cwe: ["CWE-918"], owner: "u-adwoa", dueAt: ahead(26 * D), firstSeen: ago(4 * D), lastSeen: ago(2 * H), impact: "If user input ever reached an axios URL, it could make the server call internal addresses.", fix: "Upgrade to axios 1.8.2 or later." }),
  ]

  const rules: PulseSeed["rules"] = [
    { id: "r1", key: "R1", title: "Brute force on one account", description: "10 or more failed sign-ins to one account in 10 minutes", severity: "high", mode: "auto", autoActions: ["signin_throttle"], params: "≥ 10 failures / 10 min", hits7d: 3, pending: null },
    { id: "r2", key: "R2", title: "Password stuffing from one address", description: "One IP tries 20 or more different accounts in 10 minutes", severity: "high", mode: "auto", autoActions: ["ip_block"], params: "≥ 20 accounts / 10 min · block 1 h", hits7d: 2, pending: null },
    { id: "r3", key: "R3", title: "Impossible travel", description: "Sign-ins from two places too far apart for the time between them", severity: "high", mode: "alert", autoActions: [], params: "> 900 km/h", hits7d: 1, pending: null },
    { id: "r4", key: "R4", title: "New device, then a sensitive action", description: "A sign-in from a new device followed within 1 hour by payments, bank details, exports or role changes", severity: "critical", mode: "auto", autoActions: ["session_stepup"], params: "within 1 h", hits7d: 0, pending: null },
    { id: "r5", key: "R5", title: "Role or SoD change outside working hours", description: "Role grants or SoD overrides outside 07:00–19:00 Accra", severity: "medium", mode: "alert", autoActions: [], params: "07:00–19:00", hits7d: 1, pending: null },
    { id: "r6", key: "R6", title: "Large export", description: "An export over 5,000 rows, or more than 5 exports in a day", severity: "medium", mode: "alert", autoActions: [], params: "> 5,000 rows or > 5 / day", hits7d: 0, pending: null },
    { id: "r7", key: "R7", title: "Webhook signature failures", description: "5 or more failed signatures in 10 minutes (Paystack, platforms)", severity: "medium", mode: "alert", autoActions: [], params: "≥ 5 / 10 min", hits7d: 1, pending: null },
    { id: "r8", key: "R8", title: "Vulnerability scanner pattern", description: "50 or more different missing pages per minute from one IP", severity: "medium", mode: "dry_run", autoActions: ["ip_block"], params: "≥ 50 distinct 404s / min", hits7d: 6, pending: { mode: "auto", by: "u-efe", at: new Date(Date.now() - 2 * 86_400_000).toISOString(), reason: "6 hits in 7 days, all real scanners; none from our own addresses" } },
    { id: "r9", key: "R9", title: "Sign-in with a breached password", description: "The password appears in public breach lists (checked privately)", severity: "high", mode: "alert", autoActions: [], params: "HIBP k-anonymity", hits7d: 0, pending: null },
    { id: "r10", key: "R10", title: "MFA reset, then a sensitive action", description: "Two-step sign-in reset followed within 24 h by a sensitive action", severity: "high", mode: "alert", autoActions: [], params: "within 24 h", hits7d: 0, pending: null },
  ]

  const alerts: Alert[] = [
    { id: "al-1", kind: "health", rule: "Down", title: "UMS is down", severity: "critical", status: "new", subject: "ums.ypfafrica.org", count: 6, firstAt: ago(6 * MIN), lastAt: ago(1 * MIN), summary: "UMS has returned 502 Bad Gateway for 6 minutes (6 checks in a row). The API and database are fine, so the problem is the UMS web server or the proxy in front of it. UMS was last released 29 hours ago, so a release is unlikely to be the cause. Runbook: restart the UMS web app.", serviceId: "s-ums", ackBy: null, ackAt: null, verdict: null, notes: [] },
    { id: "al-2", kind: "health", rule: "Credit low", title: "SMS credit: about 6 days left", severity: "medium", status: "new", subject: "SMS gateway", count: 1, firstAt: ago(2 * H), lastAt: ago(14 * MIN), summary: "1,600 messages left; YPF used about 235 a day over the last 14 days, so it runs out in about 6 days. Sign-in codes and payslip alerts use SMS. The contract also ends in 3 days.", serviceId: null, ackBy: null, ackAt: null, verdict: null, notes: [] },
    { id: "al-3", kind: "health", rule: "Missed job", title: "Studio social stats sync hasn't run for 3 hours", severity: "high", status: "new", subject: "studio-social-stats", count: 3, firstAt: ago(2 * H + 40 * MIN), lastAt: ago(10 * MIN), summary: "The hourly job last checked in 3 h 12 min ago. Its last message says the TikTok token expired, which also appears in the expiry calendar (6 days). Insights in Studio will show old numbers until it runs.", serviceId: null, ackBy: null, ackAt: null, verdict: null, notes: [] },
    { id: "al-4", kind: "health", rule: "Error spike", title: "Studio errors 9× higher after release studio@2fc4d94", severity: "high", status: "acknowledged", subject: "Studio", count: 1, firstAt: ago(50 * MIN), lastAt: ago(20 * MIN), summary: "Errors in Studio rose from about 2 an hour to 18 in the hour after release studio@2fc4d94 (58 min ago, Adwoa). Video pages are also 3× slower. The render queue has 34 waiting jobs and renders are failing with out-of-memory errors.", serviceId: "s-std", ackBy: "u-adwoa", ackAt: ago(35 * MIN), verdict: null, notes: [{ at: ago(30 * MIN), by: "u-adwoa", text: "Looking at it. Rolling back if not fixed in 30 min." }] },
    { id: "al-5", kind: "security", rule: "R2", title: "Password stuffing from 185.220.101.47 (blocked)", severity: "high", status: "closed", subject: "185.220.101.47", count: 40, firstAt: ago(15 * H + 47 * MIN), lastAt: ago(15 * H + 44 * MIN), summary: "40 sign-in attempts across 40 staff accounts from one address in 3 minutes; none succeeded. The address was blocked automatically for 1 hour, then extended to 24 h by Efe. 3 of the emails tried appear in public breach lists; all 3 have two-step sign-in.", serviceId: null, ackBy: "u-efe", ackAt: ago(10 * H), verdict: "true_positive", notes: [{ at: ago(10 * H), by: "u-efe", text: "Known Tor exit. Extended to 24 h." }] },
    { id: "al-6", kind: "security", rule: "R1", title: "10 failed sign-ins to selasi.agbeko@ypfafrica.org", severity: "high", status: "acknowledged", subject: "selasi.agbeko@ypfafrica.org", count: 12, firstAt: ago(4 * H), lastAt: ago(3 * H + 52 * MIN), summary: "12 failed sign-ins in 8 minutes from 2 addresses in Accra (one is the office). Sign-in was slowed for 15 minutes. It looks like a forgotten password, but it's a payroll account, so it's worth a call.", serviceId: null, ackBy: "u-efe", ackAt: ago(3 * H), verdict: null, notes: [] },
    { id: "al-7", kind: "security", rule: "R5", title: "Finance role granted at 21:14", severity: "medium", status: "new", subject: "finance.treasurer → u-kwame", count: 1, firstAt: ago(20 * H), lastAt: ago(20 * H), summary: "Efua Owusu granted Kwame Boateng the Treasurer role at 21:14 last night, outside working hours. The grant had a second approver (Nana Akua Addo) as required. Check it was planned.", serviceId: null, ackBy: null, ackAt: null, verdict: null, notes: [] },
    { id: "al-8", kind: "security", rule: "R7", title: "6 Paystack webhook signature failures", severity: "medium", status: "closed", subject: "/webhooks/paystack", count: 6, firstAt: ago(3 * D), lastAt: ago(3 * D), summary: "6 webhook calls with bad signatures in 4 minutes, from an address outside Paystack's published range. No state changed (signatures are checked before anything happens).", serviceId: null, ackBy: "u-kojoa", ackAt: ago(3 * D), verdict: "benign", notes: [{ at: ago(3 * D), by: "u-kojoa", text: "Internet noise; signature check did its job." }] },
  ]

  const actions: Action[] = [
    { id: "ac-1", kind: "ip_block", mode: "auto", subject: "185.220.101.47", reason: "R2: 40 accounts in 3 min", rule: "R2", alertId: "al-5", by: "system", startsAt: ago(15 * H + 44 * MIN), expiresAt: ahead(8 * H + 16 * MIN), liftedBy: null, liftedAt: null, liftNote: null },
    { id: "ac-2", kind: "signin_throttle", mode: "auto", subject: "selasi.agbeko@ypfafrica.org", reason: "R1: 12 failures in 8 min", rule: "R1", alertId: "al-6", by: "system", startsAt: ago(3 * H + 52 * MIN), expiresAt: ago(3 * H + 37 * MIN), liftedBy: null, liftedAt: null, liftNote: null },
    { id: "ac-3", kind: "ip_block", mode: "dry_run", subject: "45.148.10.0/24", reason: "R8: 212 distinct 404s in 1 min (would have blocked)", rule: "R8", alertId: null, by: "system", startsAt: ago(7 * H), expiresAt: ago(6 * H), liftedBy: null, liftedAt: null, liftNote: null },
    { id: "ac-4", kind: "ip_block", mode: "auto", subject: "41.66.200.18", reason: "R2: 22 accounts in 9 min", rule: "R2", alertId: null, by: "system", startsAt: ago(2 * D), expiresAt: ago(2 * D - H), liftedBy: "u-yawb", liftedAt: ago(2 * D - 20 * MIN), liftNote: "Staff on a mobile network after the office internet went down; added nothing to the allowlist (mobile IPs change)" },
  ]

  const policy: Policy = { sla: { critical: 2, high: 7, medium: 30, low: 90 }, killSwitch: false, allowlist: [{ cidr: "154.160.24.0/29", label: "Accra office" }, { cidr: "10.0.0.0/8", label: "Internal network" }], maxAccountLocks: 3, maxBlockHours: 24, version: 4, changedBy: "u-yawb", changedAt: ago(12 * D) }

  const devices: Device[] = [
    { id: "dv-1", owner: "u-yawb", name: "Yaw's MacBook Pro", kind: "laptop", os: "macOS", osVersion: "15.6", ownership: "ypf", apps: ["Pulse", "Finance", "People"], lastSeen: ago(20 * MIN), check: { at: ago(30 * D), passed: true, expiresAt: ahead(60 * D), failed: [] }, lostAt: null },
    { id: "dv-2", owner: "u-efe", name: "Efe's ThinkPad", kind: "laptop", os: "Windows", osVersion: "11 24H2", ownership: "ypf", apps: ["Pulse"], lastSeen: ago(2 * H), check: { at: ago(50 * D), passed: true, expiresAt: ahead(40 * D), failed: [] }, lostAt: null },
    { id: "dv-3", owner: "u-kojoa", name: "Kojo's Pixel 8", kind: "phone", os: "Android", osVersion: "15", ownership: "personal", apps: ["Pulse", "People"], lastSeen: ago(1 * H), check: { at: ago(95 * D), passed: true, expiresAt: ago(5 * D), failed: [] }, lostAt: null },
    { id: "dv-4", owner: "u-adwoa", name: "Adwoa's MacBook Air", kind: "laptop", os: "macOS", osVersion: "13.4", ownership: "personal", apps: ["Pulse", "Studio"], lastSeen: ago(40 * MIN), check: { at: ago(10 * D), passed: false, expiresAt: ahead(80 * D), failed: ["System updates are 2 versions behind"] }, lostAt: null },
    { id: "dv-5", owner: "u-ama", name: "Ama's iPhone 13", kind: "phone", os: "iOS", osVersion: "18.6", ownership: "personal", apps: ["Finance"], lastSeen: ago(5 * H), check: { at: ago(20 * D), passed: true, expiresAt: ahead(70 * D), failed: [] }, lostAt: null },
    { id: "dv-6", owner: "u-nana", name: "Nana's iPad", kind: "tablet", os: "iPadOS", osVersion: "18.5", ownership: "ypf", apps: ["Finance", "People", "Pulse"], lastSeen: ago(1 * D), check: null, lostAt: null },
    { id: "dv-7", owner: "u-samuel", name: "Samuel's Galaxy S22", kind: "phone", os: "Android", osVersion: "14", ownership: "personal", apps: ["Pulse"], lastSeen: ago(9 * D), check: { at: ago(9 * D), passed: false, expiresAt: ahead(81 * D), failed: ["Screen lock is off"] }, lostAt: null },
    { id: "dv-8", owner: "u-kojoa", name: "Old office laptop (HP)", kind: "laptop", os: "Windows", osVersion: "10", ownership: "ypf", apps: ["Finance"], lastSeen: ago(34 * D), check: null, lostAt: ago(30 * D) },
  ]

  const monday = (n: number) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + n * 7); return d.toISOString().slice(0, 10) }
  const oncall: OnCallWeek[] = [
    { weekStart: monday(-1), primary: "u-efe", backup: "u-kojoa" },
    { weekStart: monday(0), primary: "u-kojoa", backup: "u-efe" },
    { weekStart: monday(1), primary: "u-adwoa", backup: "u-yawb" },
    { weekStart: monday(2), primary: "u-efe", backup: "u-adwoa" },
    { weekStart: monday(3), primary: "u-kojoa", backup: "u-yawb" },
  ]
  const runbooks: Runbook[] = [
    { slug: "web-app-down", title: "A web app is down (502 / no answer)", services: ["s-ums", "s-web", "s-fin", "s-ppl", "s-std"], steps: ["Check the status board: if the API is also down, use \"API is down\" instead.", "Post on the status page: \"<App> is unavailable. We're on it.\"", "Open the hosting dashboard and look at the app's logs for the last 10 minutes.", "Restart the app. If it was released in the last hour, roll back to the previous version.", "Watch Pulse for 2 green checks, then resolve the status post."], updatedBy: "u-yawb", updatedAt: ago(20 * D) },
    { slug: "api-down", title: "The API is down", services: ["s-api"], steps: ["Check Postgres and Redis on the status board.", "Post on the status page: every app is affected.", "Check the API logs and Sentry for a crash loop.", "Restart; if a release went out in the last hour, roll back.", "If the database is the cause, follow \"Database problems\"."], updatedBy: "u-kojoa", updatedAt: ago(15 * D) },
    { slug: "slow-after-release", title: "Slow or erroring after a release", services: ["s-std", "s-fin", "s-ppl"], steps: ["Compare errors and speed before and after the release in Releases.", "If users are affected and there's no quick fix, roll back first, investigate second.", "Note the cause on the alert."], updatedBy: "u-adwoa", updatedAt: ago(8 * D) },
    { slug: "queue-backlog", title: "Background jobs backing up", services: ["s-jobs"], steps: ["Open Jobs and backups; find the queue with the backlog.", "Look at the failed jobs' errors (out of memory, timeouts).", "Scale the worker or lower concurrency; retry safe jobs."], updatedBy: "u-kojoa", updatedAt: ago(30 * D) },
    { slug: "sms-down", title: "SMS is down or out of credit", services: [], steps: ["Check the SMS balance in Credits.", "If out of credit: ask Finance for an urgent top-up (the lead can approve up to GHS 1,000).", "Tell staff: sign-in codes can come from the authenticator app; SMS is only the fallback.", "If the provider itself is down, switch to the backup provider in Settings (when set up)."], updatedBy: "u-yawb", updatedAt: ago(40 * D) },
    { slug: "database", title: "Database problems", services: ["s-db"], steps: ["Check connections, disk and slow queries.", "Never restore over production; restore to a new server and switch only after checking.", "Last good backup is shown in Jobs and backups."], updatedBy: "u-kojoa", updatedAt: ago(50 * D) },
  ]

  const adminAccounts: AdminAccount[] = [
    { id: "aa-1", system: "GitHub organisation", account: "Owners", holders: ["u-yawb", "u-kojoa"], mfa: "on", reviewedAt: ago(20 * D) },
    { id: "aa-2", system: "Azure", account: "Subscription owner", holders: ["u-yawb"], mfa: "on", reviewedAt: ago(20 * D) },
    { id: "aa-3", system: "Domain registrar and DNS", account: "Admin", holders: ["u-yawb", "u-nana"], mfa: "unknown", reviewedAt: null },
    { id: "aa-4", system: "Paystack", account: "Owner", holders: ["u-nana"], mfa: "on", reviewedAt: ago(60 * D) },
    { id: "aa-5", system: "Paystack", account: "Developer", holders: ["u-kojoa"], mfa: "on", reviewedAt: ago(60 * D) },
    { id: "aa-6", system: "SMS gateway", account: "Admin", holders: ["u-yawb"], mfa: "off", reviewedAt: ago(90 * D) },
    { id: "aa-7", system: "Meta Business Suite", account: "Admin", holders: ["u-adwoa", "u-nana"], mfa: "on", reviewedAt: ago(30 * D) },
    { id: "aa-8", system: "Sentry", account: "Owner", holders: ["u-kojoa"], mfa: "on", reviewedAt: ago(30 * D) },
  ]
  const leavers: Leaver[] = [
    { id: "lv-1", person: "Esi Quaye", title: "Programmes Officer", lastDay: day(6), items: [
      { label: "YPF app roles (removed automatically at end of last day)", done: false, by: null, at: null },
      { label: "Meta Business Suite: remove as editor", done: false, by: null, at: null },
      { label: "Shared Google Drive folders: transfer ownership", done: false, by: null, at: null },
      { label: "Laptop returned and wiped", done: false, by: null, at: null },
    ], closedAt: null },
    { id: "lv-2", person: "Kwesi Appiah", title: "NSS: IT support", lastDay: day(-24), items: [
      { label: "YPF app roles (removed automatically)", done: true, by: "system", at: ago(24 * D) },
      { label: "GitHub organisation: removed", done: true, by: "u-yawb", at: ago(24 * D) },
      { label: "SMS gateway admin: password changed", done: true, by: "u-yawb", at: ago(23 * D) },
    ], closedAt: ago(23 * D) },
  ]

  const statusPosts: StatusPost[] = [
    { id: "sp-2", title: "UMS is unavailable", state: "investigating", services: ["s-ums"], body: "UMS isn't loading. The team is on it. Finance, People and Studio are working normally.", at: ago(4 * MIN), by: "u-kojoa", updates: [] },
    { id: "sp-1", title: "People was slow", state: "resolved", services: ["s-ppl"], body: "People was slow to load for about 20 minutes.", at: ago(4 * D), by: "u-efe", updates: [{ at: ago(4 * D - 20 * MIN), state: "resolved", body: "Fixed. A database index was missing after an update.", by: "u-kojoa" }] },
  ]
  const tomorrowAt = (h: number) => { const t = new Date(); t.setDate(t.getDate() + 1); t.setHours(h, 0, 0, 0); return t.toISOString() }
  const maintenance: Maintenance[] = [{ id: "m-1", serviceId: "s-std", startsAt: tomorrowAt(22), endsAt: tomorrowAt(23), message: "Studio will be unavailable for about an hour for a database upgrade.", by: "u-adwoa" }]

  const prevMonth = new Date(); prevMonth.setDate(1); prevMonth.setMonth(prevMonth.getMonth() - 1)
  const summaries: BoardSummary[] = [
    { month: prevMonth.toISOString().slice(0, 7), riskLevel: "Elevated", metrics: { uptime: "99.71%", outages: 2, criticalOpen: 1, highOpen: 4, onTime: "82%", blocked: 940, incidents: 0, devices: "71%" }, text: "YPF's systems were up 99.71% of the time in October, with two short outages (People, 40 minutes; the website, 25 minutes).\n\nWe found and fixed an open database cache port within a day. One critical and four high-risk weaknesses were still open at month end, so the overall risk level is **Elevated**.\n\n940 automated attack attempts were blocked without anyone being affected.\n\n**What we need from the board:** approve the budget for an external security test in Q1.", publishedBy: "u-yawb", publishedAt: ago(20 * D) },
  ]

  return { version: SEED_VERSION, services, maintenance, statusPosts, providers, expiries, heartbeats, queues, failedJobs, drills, integrity, deploys, errors, slow, assets, findings, rules, alerts, actions, policy, devices, oncall, runbooks, adminAccounts, leavers, summaries, counters: { finding: 14, post: 2 } }
}
