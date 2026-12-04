/** YPF Pulse domain shapes (planning pack `pulse-management/07-data-model.md`). */

export type Severity = "critical" | "high" | "medium" | "low"
export type Tone = "good" | "warn" | "bad" | "info" | "brand" | "muted"

// ── Service health ──────────────────────────────────────────────────────────
export type ServiceState = "up" | "degraded" | "down" | "maintenance"
export interface Service {
  id: string
  key: string
  name: string
  app: "UMS" | "Website" | "Finance" | "People" | "Studio" | "Pulse" | "Platform"
  kind: "web" | "api" | "database" | "cache" | "worker" | "status"
  url: string
  owner: string
  criticality: "crown" | "high" | "medium"
  p95TargetMs: number
  uptimeTarget: number
  runbook: string | null
  state: ServiceState
  since: string
  latencyMs: number
  /** Last 60 minutes, one point a minute (null = failed check). */
  latency: (number | null)[]
  /** Last 30 days of uptime %, oldest first. */
  days: number[]
  checks: { kind: "http" | "deep" | "tls" | "tcp" | "dns"; target: string; ok: boolean; detail: string }[]
}
export interface Maintenance { id: string; serviceId: string; startsAt: string; endsAt: string; message: string; by: string }
export interface StatusPost { id: string; title: string; state: "investigating" | "identified" | "monitoring" | "resolved"; services: string[]; body: string; at: string; by: string; updates: { at: string; state: StatusPost["state"]; body: string; by: string }[] }

// ── Credits, quotas and renewals ────────────────────────────────────────────
export interface Provider {
  id: string
  kind: "sms" | "email" | "paystack" | "ai" | "storage" | "cloud"
  name: string
  unit: string
  balance: number
  /** For quotas: the limit; for spend: the cap. */
  limit: number | null
  hasApi: boolean
  warnDays: number
  criticalDays: number
  /** Last 14 days of use per day, oldest first. */
  dailyUse: number[]
  extra: Record<string, number | string>
  topups: { at: string; amount: string; units: number; by: string }[]
  /** "balance" counts down; "quota" resets daily/monthly; "spend" counts up to a cap. */
  mode: "balance" | "quota" | "spend"
  readAt: string
}
export interface Expiry { id: string; kind: "domain" | "certificate" | "api_key" | "oauth_token" | "contract"; name: string; owner: string; expiresAt: string; source: "auto" | "manual"; link: string | null; note: string }

// ── Jobs and backups ────────────────────────────────────────────────────────
export interface Heartbeat { id: string; key: string; name: string; schedule: string; everyMin: number; graceMin: number; lastAt: string | null; owner: string; kind: "job" | "backup"; data: Record<string, string> }
export interface QueueStat { name: string; module: string; waiting: number; active: number; failed: number; oldestSec: number }
export interface FailedJob { id: string; queue: string; name: string; error: string; at: string; attempts: number; safeRetry: boolean }
export interface RestoreDrill { id: string; at: string; by: string; minutes: number; ok: boolean; note: string }
export interface IntegrityCheck { id: string; name: string; at: string; ok: boolean; detail: string }

// ── Errors and releases ─────────────────────────────────────────────────────
export interface Deploy { id: string; app: Service["app"]; version: string; commit: string; actor: string; at: string; note: string }
export interface ErrorSeries { app: Service["app"]; hourly: number[] }
export interface SlowEndpoint { app: Service["app"]; route: string; p95: number; prev: number }

// ── Security ────────────────────────────────────────────────────────────────
export interface Asset { id: string; type: "repo" | "app" | "domain" | "host" | "cloud" | "third_party"; name: string; owner: string; criticality: "crown" | "high" | "medium" | "low"; dataHeld: string[]; exposure: "internet" | "internal"; verifiedAt: string | null; verifyMethod: "github_app" | "dns_txt" | "well_known" | "manual" | null }
export type FindingStatus = "open" | "in_progress" | "fixed_pending_verify" | "closed" | "risk_accepted" | "false_positive"
export interface Finding {
  id: string
  ref: string
  title: string
  kind: "dependency" | "code" | "secret" | "config" | "surface" | "email" | "manual"
  severity: Severity
  severityReason: string
  status: FindingStatus
  sources: string[]
  assetId: string
  location: string
  cve: string[]
  cwe: string[]
  owner: string
  dueAt: string
  firstSeen: string
  lastSeen: string
  impact: string
  fix: string
  issue: number | null
  regressions: number
  risk: { reason: string; control: string; expiresAt: string; approvedBy: string } | null
  events: { at: string; by: string; text: string }[]
  /** Reminder bookkeeping: the day the owner was last reminded, and when the lead was told it's overdue. */
  remindedOn?: string | null
  escalatedAt?: string | null
}
export type RuleMode = "off" | "dry_run" | "alert" | "auto"
export interface Rule {
  id: string; key: string; title: string; description: string; severity: Severity; mode: RuleMode; autoActions: ("ip_block" | "signin_throttle" | "session_stepup")[]; params: string; hits7d: number
  /**
   * A mode change waiting for someone else (pulse.rules.draft → pulse.rules.manage).
   * Analysts' changes always wait; switching to automatic always needs two people.
   */
  pending?: { mode: RuleMode; by: string; at: string; reason: string } | null
}
export interface Alert {
  id: string
  kind: "security" | "health"
  rule: string
  title: string
  severity: Severity
  status: "new" | "acknowledged" | "closed"
  subject: string
  count: number
  firstAt: string
  lastAt: string
  summary: string
  serviceId: string | null
  ackBy: string | null
  ackAt: string | null
  verdict: "true_positive" | "benign" | "false_positive" | null
  notes: { at: string; by: string; text: string }[]
}
export type ActionKind = "ip_block" | "signin_throttle" | "session_stepup" | "revoke_sessions" | "revoke_device" | "disable_account" | "payouts_freeze" | "maintenance"
export interface Action { id: string; kind: ActionKind; mode: "auto" | "human" | "dry_run"; subject: string; reason: string; rule: string | null; alertId: string | null; by: string; startsAt: string; expiresAt: string | null; liftedBy: string | null; liftedAt: string | null; liftNote: string | null }
export interface Policy { sla: Record<Severity, number>; killSwitch: boolean; allowlist: { cidr: string; label: string }[]; maxAccountLocks: number; maxBlockHours: number; version: number; changedBy: string; changedAt: string }

// ── Devices, people, access ─────────────────────────────────────────────────
export interface Device { id: string; owner: string; name: string; kind: "laptop" | "phone" | "tablet"; os: string; osVersion: string; ownership: "ypf" | "personal"; apps: string[]; lastSeen: string; check: { at: string; passed: boolean; expiresAt: string; failed: string[] } | null; lostAt: string | null }
export interface OnCallWeek { weekStart: string; primary: string; backup: string }
export interface Runbook { slug: string; title: string; services: string[]; steps: string[]; updatedBy: string; updatedAt: string }
export interface AdminAccount { id: string; system: string; account: string; holders: string[]; mfa: "on" | "off" | "unknown"; reviewedAt: string | null }
export interface Leaver { id: string; person: string; title: string; lastDay: string; items: { label: string; done: boolean; by: string | null; at: string | null }[]; closedAt: string | null }
export interface BoardSummary { month: string; riskLevel: "Low" | "Guarded" | "Elevated" | "High"; metrics: Record<string, number | string>; text: string; publishedBy: string | null; publishedAt: string | null }

export interface PulseTask { id: string; kind: "ALERT" | "FINDING" | "CREDIT" | "JOB" | "LEAVER" | "SUMMARY" | "RULE"; title: string; detail: string; href: string; at: string; tone: Tone }
