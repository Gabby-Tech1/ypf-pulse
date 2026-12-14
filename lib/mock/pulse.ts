/**
 * In-browser stand-in for the `pulse` backend module. Same rules as the
 * planning pack: only three reversible automatic actions, bigger actions need
 * the approval PIN, nobody accepts risk on their own finding, a finding only
 * closes after a verify scan, and the kill switch stops automatic actions.
 */
import { ApiError } from "../api-error"
import type { Severity } from "../pulse/types"
import type { Action, BoardSummary, Finding, PulseTask, Rule, RuleMode, Service } from "../pulse/types"
import { isTechnical, P, permissionsFor } from "../permissions"
import { audit, auditLog, has, latency, markRead, myNotifications, notify, notifyRole, requireAal2, requireRole, requireStepUp, resetCore, rolesOf, type MockSession } from "./core"
import { ACTION_LABEL } from "../pulse/labels"
import { resetRespondMock, respondMock } from "./pulse-respond"
import { makePulseSeed, SEED_VERSION, type PulseSeed } from "./pulse-seed"
import { DEMO_USERS, STAFF_DIRECTORY, firstName, nameOf } from "./seed"

const KEY = "ypf-pulse.mock.v1"
let db: PulseSeed | null = null
const listeners = new Set<() => void>()
export function onMockChange(fn: () => void) { listeners.add(fn); return () => listeners.delete(fn) }
function load(): PulseSeed {
  if (db) return db
  try { const raw = window.localStorage.getItem(KEY); const p = raw ? upgrade(JSON.parse(raw) as PulseSeed) : null; db = p && p.version === SEED_VERSION ? p : null } catch { db = null }
  if (!db) { db = makePulseSeed(); save() }
  return db
}
/** Keeps a saved demo when the data shape moves on. */
function upgrade(d: PulseSeed): PulseSeed {
  if (d.version === 3) {
    // v4: any pending rule change (not just "switch to automatic"), with who asked and why.
    d.rules = d.rules.map((r) => {
      const { pendingAuto, ...rest } = r as Rule & { pendingAuto?: string | null }
      return { ...rest, pending: pendingAuto ? { mode: "auto", by: pendingAuto, at: nowIso(), reason: "Asked before reasons were recorded" } : null }
    })
    d.version = 4
  }
  return d
}
function save() { try { window.localStorage.setItem(KEY, JSON.stringify(db)) } catch { /* private mode */ } listeners.forEach((f) => f()) }
export function resetMockData() { db = makePulseSeed(); resetCore(); resetRespondMock(); save() }
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T
const nowIso = () => new Date().toISOString()
const MIN = 60_000

const permsOf = (s: MockSession) => permissionsFor(rolesOf(s.constituentId))
const MODE_LABEL: Record<RuleMode, string> = { off: "off", dry_run: "watch only", alert: "alert", auto: "automatic" }
const tech = (s: MockSession) => { if (!has(s, "pulse.lead", "pulse.analyst", "pulse.engineer", "pulse.responder")) throw new ApiError("Only the technical team can see this", 403) }
const isLead = (s: MockSession) => has(s, "pulse.lead")
const canTriage = (s: MockSession) => has(s, "pulse.lead", "pulse.analyst", "pulse.responder")

// ── Derived numbers ─────────────────────────────────────────────────────────
export function forecast(p: PulseSeed["providers"][number]) {
  const avg = p.dailyUse.reduce<number>((a, b) => a + (b ?? 0), 0) / Math.max(1, p.dailyUse.length)
  if (p.mode === "balance") {
    const daysLeft = avg > 0 ? p.balance / avg : Infinity
    const level = p.kind === "paystack" ? (String(p.extra["Next payroll"] ?? "").match(/GHS ([\d,]+)/) && p.balance < Number(String(p.extra["Next payroll"]).match(/GHS ([\d,]+)/)![1].replace(/,/g, "")) ? "warn" : "ok") : daysLeft <= p.criticalDays ? "critical" : daysLeft <= p.warnDays ? "warn" : "ok"
    return { avg, daysLeft, used: null as number | null, level: level as "ok" | "warn" | "critical" }
  }
  if (p.mode === "quota") {
    const used = p.limit ? p.balance / p.limit : 0
    const bounce = parseFloat(String(p.extra["Bounce rate"] ?? "0"))
    return { avg, daysLeft: Infinity, used, level: (used >= 0.95 || bounce > 5 ? "critical" : used >= 0.8 || bounce > 3 ? "warn" : "ok") as "ok" | "warn" | "critical" }
  }
  const used = p.limit ? p.balance / p.limit : 0
  const today = new Date()
  const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate()
  const projected = p.kind === "storage" ? null : p.balance + avg * (daysInMonth - today.getDate())
  const daysLeft = p.kind === "storage" && p.limit ? (p.limit - p.balance) / Math.max(0.01, avg) : Infinity
  const level = p.kind === "storage" ? (daysLeft <= p.criticalDays ? "critical" : daysLeft <= p.warnDays ? "warn" : "ok") : used >= 0.95 || (projected && p.limit && projected > p.limit) ? (used >= 0.95 ? "critical" : "warn") : used >= 0.8 ? "warn" : "ok"
  return { avg, daysLeft, used, projected, level: level as "ok" | "warn" | "critical" }
}
export function heartbeatState(h: PulseSeed["heartbeats"][number]) {
  if (!h.lastAt) return "late" as const
  const due = Date.parse(h.lastAt) + (h.everyMin + h.graceMin) * MIN
  return Date.now() > due ? ("late" as const) : ("ok" as const)
}
const expiryDays = (iso: string) => Math.ceil((Date.parse(iso) - Date.now()) / 86_400_000)
function riskLevel(d: PulseSeed) {
  const open = d.findings.filter((f) => ["open", "in_progress", "fixed_pending_verify"].includes(f.status))
  const crit = open.filter((f) => f.severity === "critical").length
  const high = open.filter((f) => f.severity === "high").length
  const overdue = open.filter((f) => Date.parse(f.dueAt) < Date.now()).length
  return crit > 1 || (crit && overdue) ? "High" : crit || high > 3 ? "Elevated" : high || overdue ? "Guarded" : "Low"
}

/**
 * Deadline reminders (FX-2). Runs whenever Pulse loads (the backend runs it as
 * a daily job): owners are reminded once a day when a finding is due within
 * 2 days; when it goes overdue, the owner and the lead are told once.
 */
function sweepReminders(d: PulseSeed) {
  const today = nowIso().slice(0, 10)
  const leads = DEMO_USERS.filter((u) => u.roles.includes("pulse.lead"))
  let changed = false
  for (const f of d.findings) {
    if (!["open", "in_progress"].includes(f.status)) continue
    const left = Math.ceil((Date.parse(f.dueAt) - Date.now()) / 86_400_000)
    if (left < 0) {
      if (f.escalatedAt) continue
      f.escalatedAt = nowIso()
      notify(f.owner, { title: `Overdue: ${f.ref}`, body: `${f.title} · ${-left} day${left === -1 ? "" : "s"} past the deadline`, href: `/findings/${f.id}`, tone: "bad" })
      for (const l of leads.filter((x) => x.constituentId !== f.owner)) notify(l.constituentId, { title: `Overdue: ${f.ref} (${firstName(f.owner)})`, body: `${f.title} · ${f.severity} · ${-left} day${left === -1 ? "" : "s"} late`, href: `/findings/${f.id}`, tone: "bad" })
      f.events.push({ at: nowIso(), by: "system", text: `Past the deadline: ${nameOf(f.owner)} and the lead were told` })
      changed = true
    } else if (left <= 2 && f.remindedOn !== today) {
      f.remindedOn = today
      notify(f.owner, { title: `${f.ref} is due ${left === 0 ? "today" : left === 1 ? "tomorrow" : `in ${left} days`}`, body: f.title, href: `/findings/${f.id}`, tone: "warn" })
      f.events.push({ at: nowIso(), by: "system", text: `Reminder sent to ${nameOf(f.owner)}: due ${left === 0 ? "today" : left === 1 ? "tomorrow" : `in ${left} days`}` })
      changed = true
    }
  }
  if (changed) save()
}

// ── Public API ──────────────────────────────────────────────────────────────
export const mockPulse = {
  ...respondMock,
  async overview() {
    await latency()
    const s = requireAal2()
    tech(s)
    const d = load()
    sweepReminders(d)
    const open = d.findings.filter((f) => ["open", "in_progress", "fixed_pending_verify"].includes(f.status))
    const week = d.oncall.find((w) => Date.parse(w.weekStart) <= Date.now() && Date.now() < Date.parse(w.weekStart) + 7 * 86_400_000) ?? d.oncall[0]
    return clone({
      services: d.services,
      providers: d.providers.map((p) => ({ ...p, f: forecast(p) })),
      lateJobs: d.heartbeats.filter((h) => heartbeatState(h) === "late"),
      expiringSoon: d.expiries.filter((x) => expiryDays(x.expiresAt) <= 7).sort((a, b) => a.expiresAt.localeCompare(b.expiresAt)),
      alerts: d.alerts.filter((a) => a.status !== "closed").sort((a, b) => sevRank(a.severity) - sevRank(b.severity) || b.lastAt.localeCompare(a.lastAt)),
      findings: { open: open.length, critical: open.filter((f) => f.severity === "critical").length, high: open.filter((f) => f.severity === "high").length, overdue: open.filter((f) => Date.parse(f.dueAt) < Date.now()).length, mine: open.filter((f) => f.owner === s.constituentId).length },
      activeBlocks: d.actions.filter((a) => a.mode !== "dry_run" && !a.liftedAt && a.expiresAt && Date.parse(a.expiresAt) > Date.now()).length,
      blocked24h: d.alerts.filter((a) => a.kind === "security" && Date.now() - Date.parse(a.lastAt) < 86_400_000).reduce((n, a) => n + a.count, 0),
      oncall: week,
      deploys: d.deploys.slice(0, 4),
      statusPost: d.statusPosts.find((p) => p.state !== "resolved") ?? null,
      killSwitch: d.policy.killSwitch,
      riskLevel: riskLevel(d),
    })
  },

  // ── Services and status ──
  async services() { await latency(); tech(requireAal2()); const d = load(); return clone({ services: d.services, maintenance: d.maintenance, posts: d.statusPosts }) },
  async service(id: string) {
    await latency()
    tech(requireAal2())
    const d = load()
    const sv = d.services.find((x) => x.id === id)
    if (!sv) throw new ApiError("Service not found", 404)
    return clone({ service: sv, runbook: d.runbooks.find((r) => r.slug === sv.runbook) ?? null, alerts: d.alerts.filter((a) => a.serviceId === id), deploys: d.deploys.filter((x) => x.app === sv.app).slice(0, 5), maintenance: d.maintenance.filter((m) => m.serviceId === id) })
  },
  /** Demo: run the service's checks now (UMS recovers if it was restarted). */
  async checkNow(id: string) {
    await new Promise((r) => setTimeout(r, 700))
    const s = requireAal2()
    tech(s)
    const d = load()
    const sv = d.services.find((x) => x.id === id)!
    const restarted = d.alerts.some((a) => a.serviceId === id && a.notes.some((n) => /restart/i.test(n.text)))
    if (sv.state === "down" && restarted) recover(d, sv, s.constituentId)
    else { sv.latency = [...sv.latency.slice(1), sv.state === "down" ? null : Math.round(sv.latencyMs * (0.9 + Math.random() * 0.2))] }
    save()
    return clone(sv)
  },
  async postStatus(input: { title: string; state: "investigating" | "identified" | "monitoring" | "resolved"; services: string[]; body: string; public?: boolean }, postId?: string) {
    await latency()
    const s = requireAal2()
    if (!canTriage(s)) throw new ApiError("Responders, analysts and the lead post status updates", 403)
    if (input.body.trim().length < 10) throw new ApiError("Write a short update people can understand", 422)
    if (/\b(\d{1,3}\.){3}\d{1,3}\b|stack|exception|ECONN|postgres|redis|:\d{4}\b/i.test(input.body)) throw new ApiError("Keep technical details (addresses, errors, versions) off the status page", 422)
    const d = load()
    if (postId) {
      const p = d.statusPosts.find((x) => x.id === postId)!
      p.updates.push({ at: nowIso(), state: input.state, body: input.body.trim(), by: s.constituentId })
      p.state = input.state
    } else {
      if (input.title.trim().length < 4) throw new ApiError("Give it a short title", 422)
      d.statusPosts.unshift({ id: `sp-${++d.counters.post}`, title: input.title.trim(), state: input.state, services: input.services, body: input.body.trim(), at: nowIso(), by: s.constituentId, updates: [] })
    }
    save()
    await audit(s.constituentId, "pulse.status_posted", input.title || postId || "", input.state)
  },
  async addMaintenance(input: { serviceId: string; startsAt: string; endsAt: string; message: string }) {
    await latency()
    const s = requireAal2()
    if (!has(s, "pulse.lead", "pulse.analyst", "pulse.engineer")) throw new ApiError("Not allowed", 403)
    if (!input.startsAt || !input.endsAt || input.endsAt <= input.startsAt) throw new ApiError("The end must be after the start", 422)
    if (input.message.trim().length < 10) throw new ApiError("Say what staff will see", 422)
    const d = load()
    d.maintenance.push({ id: `m-${Date.now().toString(36)}`, ...input, message: input.message.trim(), by: s.constituentId })
    save()
    await audit(s.constituentId, "pulse.maintenance_planned", d.services.find((x) => x.id === input.serviceId)?.name ?? "", `${input.startsAt} → ${input.endsAt}`)
  },
  async removeMaintenance(id: string) { await latency(); const s = requireAal2(); tech(s); const d = load(); d.maintenance = d.maintenance.filter((m) => m.id !== id); save() },

  // ── Credits, quotas, renewals ──
  async credits() { await latency(); tech(requireAal2()); const d = load(); return clone({ providers: d.providers.map((p) => ({ ...p, f: forecast(p) })), expiries: [...d.expiries].sort((a, b) => a.expiresAt.localeCompare(b.expiresAt)) }) },
  async recordTopup(id: string, units: number, amount: string) {
    await latency()
    const s = requireAal2()
    tech(s)
    if (!(units > 0)) throw new ApiError("Enter how much was added", 422)
    const d = load()
    const p = d.providers.find((x) => x.id === id)!
    p.balance += units
    p.topups.unshift({ at: nowIso(), amount: amount || "—", units, by: s.constituentId })
    p.readAt = nowIso()
    for (const a of d.alerts) if (a.rule === "Credit low" && a.subject === p.name && a.status !== "closed") { a.status = "closed"; a.verdict = "true_positive"; a.notes.push({ at: nowIso(), by: s.constituentId, text: `Topped up ${units.toLocaleString()} ${p.unit}` }) }
    save()
    await audit(s.constituentId, "pulse.topup_recorded", p.name, `${units} ${p.unit} · ${amount}`)
  },
  async requestTopup(id: string, amount: string) {
    await latency()
    const s = requireAal2()
    tech(s)
    if (!/^\d+(\.\d{1,2})?$/.test(amount)) throw new ApiError("Enter an amount like 600.00", 422)
    const d = load()
    const p = d.providers.find((x) => x.id === id)!
    const ref = `FIN-SR-${Math.floor(1000 + Math.random() * 8999)}`
    p.extra["Top-up requested"] = `${ref} · GHS ${Number(amount).toFixed(2)} · waiting for Finance`
    save()
    await audit(s.constituentId, "pulse.topup_requested", p.name, `${ref} GHS ${amount}`)
    return ref
  },
  async saveThresholds(id: string, warnDays: number, criticalDays: number, limits?: { quota?: number | null; floor?: number | null }) {
    void limits
    await latency()
    const s = requireAal2()
    if (!has(s, "pulse.lead", "pulse.analyst", "pulse.engineer")) throw new ApiError("Not allowed", 403)
    if (criticalDays > warnDays) throw new ApiError("The critical level must be lower than the warning level", 422)
    const d = load()
    Object.assign(d.providers.find((x) => x.id === id)!, { warnDays, criticalDays })
    save()
  },
  async addExpiry(input: { kind: PulseSeed["expiries"][number]["kind"]; name: string; owner: string; expiresAt: string; note: string }) {
    await latency()
    const s = requireAal2()
    tech(s)
    if (input.name.trim().length < 3 || !input.expiresAt) throw new ApiError("Add a name and a date", 422)
    const d = load()
    d.expiries.push({ id: `x-${Date.now().toString(36)}`, ...input, name: input.name.trim(), expiresAt: new Date(`${input.expiresAt}T12:00:00`).toISOString(), source: "manual", link: null })
    save()
  },
  async renewExpiry(id: string, newDate: string) {
    await latency()
    const s = requireAal2()
    tech(s)
    const d = load()
    const x = d.expiries.find((e) => e.id === id)!
    if (!newDate || new Date(`${newDate}T12:00:00`).getTime() <= Date.parse(x.expiresAt)) throw new ApiError("Choose a date after the current expiry", 422)
    x.expiresAt = new Date(`${newDate}T12:00:00`).toISOString()
    x.note = `Renewed by ${firstName(s.constituentId)} on ${new Date().toLocaleDateString("en-GB")}`
    save()
    await audit(s.constituentId, "pulse.expiry_renewed", x.name, newDate)
  },

  // ── Jobs and backups ──
  async jobs() { await latency(); tech(requireAal2()); const d = load(); return clone({ heartbeats: d.heartbeats.map((h) => ({ ...h, state: heartbeatState(h) })), queues: d.queues, failed: d.failedJobs, drills: d.drills, integrity: d.integrity }) },
  async retryJob(id: string) {
    await new Promise((r) => setTimeout(r, 600))
    const s = requireAal2()
    if (!has(s, "pulse.lead", "pulse.analyst", "pulse.engineer", "pulse.responder")) throw new ApiError("Not allowed", 403)
    const d = load()
    const j = d.failedJobs.find((x) => x.id === id)
    if (!j) return
    if (!j.safeRetry) throw new ApiError("This job isn't marked safe to retry (it may send something twice). Fix the cause first.", 409)
    d.failedJobs = d.failedJobs.filter((x) => x.id !== id)
    const q = d.queues.find((x) => x.name === j.queue)
    if (q) { q.failed = Math.max(0, q.failed - 1); q.waiting += 1 }
    save()
    await audit(s.constituentId, "pulse.job_retried", j.name, j.queue)
  },
  async recordDrill(minutes: number, ok: boolean, note: string) {
    await latency()
    const s = requireAal2()
    tech(s)
    if (!(minutes > 0)) throw new ApiError("How long did the restore take?", 422)
    const d = load()
    d.drills.unshift({ id: `d-${Date.now().toString(36)}`, at: nowIso(), by: s.constituentId, minutes, ok, note: note.trim() })
    save()
    await audit(s.constituentId, "pulse.restore_drill", ok ? "passed" : "failed", `${minutes} min`)
  },
  async runHeartbeat(key: string) {
    await new Promise((r) => setTimeout(r, 900))
    const s = requireAal2()
    tech(s)
    const d = load()
    const h = d.heartbeats.find((x) => x.key === key)!
    if (key === "studio-social-stats") {
      const tok = d.expiries.find((x) => x.name.includes("TikTok"))
      if (tok && expiryDays(tok.expiresAt) < 30) { h.data = { Last: `Manual run by ${firstName(s.constituentId)}: Instagram ok, TikTok still failing (token)` } }
    }
    h.lastAt = nowIso()
    for (const a of d.alerts) if (a.rule === "Missed job" && a.subject === key && a.status !== "closed") { a.status = "closed"; a.verdict = "true_positive"; a.notes.push({ at: nowIso(), by: s.constituentId, text: "Ran by hand; checked in" }) }
    save()
    return clone(h)
  },

  // ── Releases ──
  async releases() { await latency(); tech(requireAal2()); const d = load(); return clone({ deploys: d.deploys, errors: d.errors, slow: d.slow, timeline: [] as import("../pulse/types").TimelineItem[] }) },

  // ── Assets ──
  async assets() { await latency(); tech(requireAal2()); return clone(load().assets) },
  async addAsset(input: { type: PulseSeed["assets"][number]["type"]; name: string; owner: string; criticality: PulseSeed["assets"][number]["criticality"]; exposure: "internet" | "internal"; dataHeld: string[] }) {
    await latency()
    const s = requireAal2()
    if (!has(s, "pulse.lead", "pulse.analyst")) throw new ApiError("Analysts and the lead manage assets", 403)
    if (input.name.trim().length < 3) throw new ApiError("Name the asset", 422)
    const d = load()
    if (d.assets.some((a) => a.type === input.type && a.name.toLowerCase() === input.name.trim().toLowerCase())) throw new ApiError("That asset is already listed", 409)
    d.assets.push({ id: `a-${Date.now().toString(36)}`, ...input, name: input.name.trim(), verifiedAt: input.type === "third_party" ? null : null, verifyMethod: null })
    save()
    await audit(s.constituentId, "pulse.asset_added", input.name.trim(), input.type)
  },
  /** Demo: the DNS record or file is "found" so scanning can start. */
  async verifyAsset(id: string, _method?: "dns_txt" | "well_known" | "manual", _reason?: string) {
    await new Promise((r) => setTimeout(r, 900))
    const s = requireAal2()
    if (!has(s, "pulse.lead", "pulse.analyst")) throw new ApiError("Not allowed", 403)
    const d = load()
    const a = d.assets.find((x) => x.id === id)!
    if (a.type === "third_party") throw new ApiError("Third parties are never scanned; track them in the admin accounts register", 422)
    a.verifiedAt = nowIso()
    a.verifyMethod = a.type === "repo" ? "github_app" : a.type === "host" ? "well_known" : a.type === "cloud" ? "manual" : "dns_txt"
    save()
    await audit(s.constituentId, "pulse.asset_verified", a.name, a.verifyMethod)
  },

  // ── Findings ──
  async findings() {
    await latency()
    const s = requireAal2()
    tech(s)
    const d = load()
    sweepReminders(d)
    const all = has(s, "pulse.lead", "pulse.analyst", "pulse.responder")
    return clone(d.findings.filter((f) => all || f.owner === s.constituentId).map((f) => ({ ...f, asset: d.assets.find((a) => a.id === f.assetId)?.name ?? "" })))
  },
  async finding(id: string) {
    await latency()
    const s = requireAal2()
    tech(s)
    const d = load()
    const f = d.findings.find((x) => x.id === id)
    if (!f) throw new ApiError("Not found", 404)
    if (!has(s, "pulse.lead", "pulse.analyst", "pulse.responder") && f.owner !== s.constituentId) throw new ApiError("This finding belongs to another team", 403)
    return clone({ ...f, asset: d.assets.find((a) => a.id === f.assetId) ?? null })
  },
  async updateFinding(id: string, patch: { status?: "open" | "in_progress" | "fixed_pending_verify"; owner?: string; note?: string; rotated?: boolean }) {
    await latency()
    const s = requireAal2()
    const d = load()
    const f = d.findings.find((x) => x.id === id)!
    const own = f.owner === s.constituentId
    if (!own && !has(s, "pulse.lead", "pulse.analyst")) throw new ApiError("Only the owner, an analyst or the lead can update it", 403)
    if (["closed", "false_positive"].includes(f.status)) throw new ApiError("It's closed. It reopens automatically if a scan finds it again.", 409)
    if (patch.status === "fixed_pending_verify" && f.kind === "secret" && !patch.rotated && !f.events.some((e) => e.text.includes("rotated"))) throw new ApiError("Rotate the secret first and tick \"rotated\". Removing it from the code isn't enough.", 422)
    if (patch.rotated) f.events.push({ at: nowIso(), by: s.constituentId, text: "Secret rotated at the provider" })
    if (patch.owner && patch.owner !== f.owner) { f.events.push({ at: nowIso(), by: s.constituentId, text: `Owner changed to ${nameOf(patch.owner)}` }); f.owner = patch.owner; notify(patch.owner, { title: `${f.ref} is now yours`, body: f.title, href: `/findings/${f.id}`, tone: "info" }) }
    if (patch.status && patch.status !== f.status) { if (patch.status === "open") { f.escalatedAt = null; f.remindedOn = null } f.status = patch.status; f.events.push({ at: nowIso(), by: s.constituentId, text: patch.status === "fixed_pending_verify" ? "Marked fixed: waiting for the verify scan" : patch.status === "in_progress" ? "Started work" : "Reopened" }) }
    if (patch.note?.trim()) f.events.push({ at: nowIso(), by: s.constituentId, text: patch.note.trim() })
    save()
    await audit(s.constituentId, "pulse.finding_updated", f.ref, JSON.stringify(patch))
  },
  /** Demo verify scan: a finding marked fixed closes; anything else is still found. */
  async verifyScan(id: string) {
    await new Promise((r) => setTimeout(r, 1200))
    const s = requireAal2()
    tech(s)
    if (!permsOf(s).has(P.SCANS_RUN)) throw new ApiError("Ask an engineer or analyst to run the scan, or wait for tonight's", 403)
    const d = load()
    const f = d.findings.find((x) => x.id === id)!
    f.lastSeen = nowIso()
    if (f.status === "fixed_pending_verify") {
      f.status = "closed"
      const daysTaken = Math.max(1, Math.round((Date.now() - Date.parse(f.firstSeen)) / 86_400_000))
      f.events.push({ at: nowIso(), by: "system", text: `Verify scan clean: closed in ${daysTaken} day${daysTaken > 1 ? "s" : ""}${Date.now() <= Date.parse(f.dueAt) ? ", within deadline" : ", after the deadline"}` })
      save()
      return { closed: true }
    }
    f.events.push({ at: nowIso(), by: "system", text: "Verify scan: still present" })
    save()
    return { closed: false }
  },
  async createIssue(id: string) {
    await latency()
    const s = requireAal2()
    tech(s)
    const d = load()
    const f = d.findings.find((x) => x.id === id)!
    if (f.issue) return f.issue
    f.issue = 300 + Math.floor(Math.random() * 99)
    f.events.push({ at: nowIso(), by: s.constituentId, text: `GitHub issue #${f.issue} created` })
    save()
    return f.issue
  },
  async acceptRisk(id: string, input: { reason: string; control: string; days: number }) {
    await latency()
    const s = requireAal2()
    requireRole(s, "pulse.lead")
    const d = load()
    const f = d.findings.find((x) => x.id === id)!
    if (f.owner === s.constituentId) throw new ApiError("You own this finding, so someone else must accept the risk", 403, "SOD_SELF")
    if (input.reason.trim().length < 10 || input.control.trim().length < 5) throw new ApiError("Give the reason and what reduces the risk meanwhile", 422)
    if (!(input.days > 0 && input.days <= 180)) throw new ApiError("Risk acceptance lasts at most 180 days", 422)
    if (f.severity === "critical") throw new ApiError("Critical risks also need the Executive Director (demo: not available here)", 422)
    requireStepUp(s)
    f.status = "risk_accepted"
    f.risk = { reason: input.reason.trim(), control: input.control.trim(), expiresAt: new Date(Date.now() + input.days * 86_400_000).toISOString(), approvedBy: s.constituentId }
    f.events.push({ at: nowIso(), by: s.constituentId, text: `Risk accepted for ${input.days} days: ${input.reason.trim()}` })
    save()
    notify(f.owner, { title: `Risk accepted: ${f.ref}`, body: `Until ${f.risk.expiresAt.slice(0, 10)}`, href: `/findings/${f.id}`, tone: "warn" })
    await audit(s.constituentId, "pulse.risk_accepted", f.ref, `${input.days} days`, input.reason.trim())
  },
  async falsePositive(id: string, reason: string) {
    await latency()
    const s = requireAal2()
    if (!has(s, "pulse.lead", "pulse.analyst")) throw new ApiError("Analysts and the lead mark false positives", 403)
    const d = load()
    const f = d.findings.find((x) => x.id === id)!
    if (f.owner === s.constituentId) throw new ApiError("You own this finding, so someone else must mark it", 403, "SOD_SELF")
    if (reason.trim().length < 10) throw new ApiError("Explain why it isn't a real problem", 422)
    f.status = "false_positive"
    f.events.push({ at: nowIso(), by: s.constituentId, text: `False positive: ${reason.trim()}` })
    save()
    await audit(s.constituentId, "pulse.false_positive", f.ref, null, reason.trim())
  },
  async addManualFinding(input: { title: string; severity: Severity; assetId: string; location: string; impact: string; fix: string; owner: string; source: string }) {
    await latency()
    const s = requireAal2()
    if (!has(s, "pulse.lead", "pulse.analyst")) throw new ApiError("Analysts and the lead add findings", 403)
    if (input.title.trim().length < 6 || input.impact.trim().length < 10) throw new ApiError("Add a title and what it means", 422)
    const d = load()
    const n = ++d.counters.finding
    const due = new Date(Date.now() + d.policy.sla[input.severity] * 86_400_000).toISOString()
    const f: Finding = { id: `f-${n}`, ref: `PUL-${String(n).padStart(3, "0")}`, title: input.title.trim(), kind: "manual", severity: input.severity, severityReason: `Set by ${firstName(s.constituentId)} (${input.source})`, status: "open", sources: [input.source], assetId: input.assetId, location: input.location.trim(), cve: [], cwe: [], owner: input.owner, dueAt: due, firstSeen: nowIso(), lastSeen: nowIso(), impact: input.impact.trim(), fix: input.fix.trim(), issue: null, regressions: 0, risk: null, events: [{ at: nowIso(), by: s.constituentId, text: `Added from ${input.source}` }] }
    d.findings.unshift(f)
    save()
    notify(input.owner, { title: `New finding for you: ${f.ref}`, body: f.title, href: `/findings/${f.id}`, tone: input.severity === "critical" || input.severity === "high" ? "bad" : "warn" })
    return f.id
  },

  // ── Alerts and actions ──
  /** Health alerts go to the whole technical team; security alerts only to pulse.alerts.read holders. */
  async alerts() { await latency(); const s = requireAal2(); tech(s); const d = load(); const sec = permsOf(s).has(P.ALERTS_READ); return clone(d.alerts.filter((a) => sec || a.kind === "health").sort((a, b) => b.lastAt.localeCompare(a.lastAt))) },
  async alert(id: string) {
    await latency()
    const s = requireAal2()
    tech(s)
    const d = load()
    const a = d.alerts.find((x) => x.id === id)
    if (!a || (a.kind === "security" && !permsOf(s).has(P.ALERTS_READ))) throw new ApiError("Not found", 404)
    const runbook = a.serviceId ? d.runbooks.find((r) => r.slug === d.services.find((x) => x.id === a.serviceId)?.runbook) ?? null : a.rule === "Credit low" ? d.runbooks.find((r) => r.slug === "sms-down") ?? null : null
    return clone({ alert: a, actions: d.actions.filter((x) => x.alertId === id), runbook, rule: d.rules.find((r) => r.key === a.rule) ?? null })
  },
  async ackAlert(id: string) {
    await latency()
    const s = requireAal2()
    tech(s)
    const d = load()
    const a = d.alerts.find((x) => x.id === id)!
    if (a.status === "new") { a.status = "acknowledged"; a.ackBy = s.constituentId; a.ackAt = nowIso() }
    save()
  },
  async noteAlert(id: string, text: string) {
    await latency()
    const s = requireAal2()
    tech(s)
    if (text.trim().length < 2) throw new ApiError("Write a note", 422)
    const d = load()
    d.alerts.find((x) => x.id === id)!.notes.push({ at: nowIso(), by: s.constituentId, text: text.trim() })
    save()
  },
  async closeAlert(id: string, verdict: "true_positive" | "benign" | "false_positive", note: string) {
    await latency()
    const s = requireAal2()
    if (!canTriage(s) && !has(s, "pulse.engineer")) throw new ApiError("Not allowed", 403)
    const d = load()
    const a = d.alerts.find((x) => x.id === id)!
    if (a.kind === "health" && a.serviceId) { const sv = d.services.find((x) => x.id === a.serviceId)!; if (sv.state === "down") throw new ApiError(`${sv.name} is still down. It closes itself when the checks pass.`, 409) }
    a.status = "closed"; a.verdict = verdict
    if (!a.ackBy) { a.ackBy = s.constituentId; a.ackAt = nowIso() }
    if (note.trim()) a.notes.push({ at: nowIso(), by: s.constituentId, text: note.trim() })
    save()
    await audit(s.constituentId, "pulse.alert_closed", a.title, verdict, note.trim() || null)
  },
  async actions() { await latency(); tech(requireAal2()); const d = load(); return clone(d.actions.sort((a, b) => b.startsAt.localeCompare(a.startsAt))) },
  async lift(id: string, note: string) {
    await latency()
    const s = requireAal2()
    if (!canTriage(s)) throw new ApiError("Responders, analysts and the lead lift blocks", 403)
    const d = load()
    const a = d.actions.find((x) => x.id === id)!
    if (a.liftedAt) return
    a.liftedAt = nowIso(); a.liftedBy = s.constituentId; a.liftNote = note.trim() || null
    save()
    notifyRole("pulse.lead", { title: `Block lifted: ${a.subject}`, body: `${nameOf(s.constituentId)}${note.trim() ? `: ${note.trim()}` : ""}`, href: "/blocks", tone: "info" }, s.constituentId)
    await audit(s.constituentId, "pulse.block_lifted", a.subject, a.kind, note.trim() || null)
  },
  async extend(id: string, hours: number) {
    await latency()
    const s = requireAal2()
    if (!canTriage(s)) throw new ApiError("Not allowed", 403)
    const d = load()
    const a = d.actions.find((x) => x.id === id)!
    if (a.kind !== "ip_block") throw new ApiError("Only address blocks can be extended", 409)
    if (hours > d.policy.maxBlockHours) throw new ApiError(`Blocks last at most ${d.policy.maxBlockHours} hours`, 422)
    a.expiresAt = new Date(Math.max(Date.now(), Date.parse(a.expiresAt ?? nowIso())) + hours * 3_600_000).toISOString()
    a.reason += ` · extended ${hours} h by ${firstName(s.constituentId)}`
    save()
  },
  /** Human actions. IP blocks need a triage role; the rest also need the approval PIN. */
  async takeAction(kind: Action["kind"], subject: string, reason: string, hours = 1) {
    await latency()
    const s = requireAal2()
    const d = load()
    if (reason.trim().length < 5) throw new ApiError("Say why", 422)
    if (kind === "ip_block") {
      if (!canTriage(s)) throw new ApiError("Not allowed", 403)
      if (!/^(\d{1,3}\.){3}\d{1,3}(\/(2[4-9]|3[0-2]))?$/.test(subject.trim())) throw new ApiError("Enter an IPv4 address or a range no wider than /24", 422)
      if (hours > d.policy.maxBlockHours) throw new ApiError(`Blocks last at most ${d.policy.maxBlockHours} hours`, 422)
      if (d.policy.allowlist.some((a) => sameNet(a.cidr, subject.trim()))) throw new ApiError("That address is on the allowlist (office or internal). Remove it from the allowlist first.", 409)
    } else {
      if (!has(s, "pulse.lead", "pulse.responder")) throw new ApiError("Only the lead or the on-call responder can do this", 403)
      if ((kind === "revoke_sessions" || kind === "disable_account") && !STAFF_DIRECTORY.some((p) => p.email === subject.trim() || p.name === subject.trim())) throw new ApiError("Choose someone from the YPF directory", 422)
      if (kind === "disable_account" && STAFF_DIRECTORY.find((p) => p.email === subject.trim())?.id === s.constituentId) throw new ApiError("You can't disable your own account", 403, "SOD_SELF")
      requireStepUp(s)
    }
    const a: Action = { id: `ac-${Date.now().toString(36)}`, kind, mode: "human", subject: subject.trim(), reason: reason.trim(), rule: null, alertId: null, by: s.constituentId, startsAt: nowIso(), expiresAt: kind === "ip_block" ? new Date(Date.now() + hours * 3_600_000).toISOString() : null, liftedBy: null, liftedAt: null, liftNote: null }
    d.actions.unshift(a)
    save()
    notifyRole("pulse.lead", { title: `${ACTION_LABEL[kind]}: ${subject.trim()}`, body: `${nameOf(s.constituentId)}: ${reason.trim()}`, href: "/blocks", tone: "warn" }, s.constituentId)
    await audit(s.constituentId, `pulse.action.${kind}`, subject.trim(), kind === "ip_block" ? `${hours} h` : null, reason.trim())
    return a
  },

  /** Pickers for the action dialogs: everyone with a YPF login, the apps, and addresses seen in recent attacks. */
  async pickers() {
    await latency()
    tech(requireAal2())
    const d = load()
    const ipRe = /^(\d{1,3}\.){3}\d{1,3}(\/\d{1,2})?$/
    const seen = new Map<string, string>()
    for (const a of d.alerts.filter((x) => x.kind === "security" && ipRe.test(x.subject))) seen.set(a.subject, `${a.title.replace(/ \(blocked\)$/, "")} · ${new Date(a.lastAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`)
    for (const a of d.actions.filter((x) => x.kind === "ip_block" && ipRe.test(x.subject))) if (!seen.has(a.subject)) seen.set(a.subject, a.reason)
    return clone({
      people: STAFF_DIRECTORY,
      apps: [...new Set(d.services.filter((x) => x.kind === "web").map((x) => x.app))],
      addresses: [...seen.entries()].map(([ip, why]) => ({ ip, why })),
      allowlist: d.policy.allowlist,
    })
  },

  // ── Rules and policy ──
  async rules() { await latency(); tech(requireAal2()); const d = load(); return clone({ rules: d.rules, policy: d.policy }) },
  /**
   * Change a detection rule's mode. The lead (pulse.rules.manage) switches
   * modes directly, except to automatic, which always needs a second person.
   * Analysts (pulse.rules.draft) ask, and the lead approves.
   */
  async setRuleMode(id: string, mode: RuleMode, reason = "") {
    await latency()
    const s = requireAal2()
    const perms = permsOf(s)
    if (!perms.has(P.RULES_MANAGE) && !perms.has(P.RULES_DRAFT)) throw new ApiError("Analysts and the lead change rules", 403)
    const d = load()
    const r = d.rules.find((x) => x.id === id)
    if (!r) throw new ApiError("Not found", 404)
    if (r.mode === mode) throw new ApiError("The rule is already in that mode", 422)
    if (mode === "auto" && !r.autoActions.length) throw new ApiError("This rule has no automatic action; it can only alert", 422)
    if (mode === "auto" || !perms.has(P.RULES_MANAGE)) {
      if (reason.trim().length < 5) throw new ApiError("Say why the rule should change", 422)
      r.pending = { mode, by: s.constituentId, at: nowIso(), reason: reason.trim() }
      save()
      notifyRole("pulse.lead", { title: `${nameOf(s.constituentId)} asks to switch rule ${r.key} to ${MODE_LABEL[mode]}`, body: reason.trim(), href: "/settings?tab=rules", tone: "warn" }, s.constituentId)
      await audit(s.constituentId, "pulse.rule_change_requested", r.key, `${r.mode} → ${mode}`, reason.trim())
      return "requested" as const
    }
    requireStepUp(s)
    const from = r.mode
    r.mode = mode
    r.pending = null
    save()
    await audit(s.constituentId, "pulse.rule_mode", r.key, `${from} → ${mode}`, reason.trim() || null)
    return "changed" as const
  },
  /** The lead approves or declines someone else's requested rule change (never their own). */
  async decideRuleChange(id: string, approve: boolean, note = "") {
    await latency()
    const s = requireAal2()
    if (!permsOf(s).has(P.RULES_MANAGE)) throw new ApiError("Only the lead switches rules", 403)
    const d = load()
    const r = d.rules.find((x) => x.id === id)
    if (!r?.pending) throw new ApiError("Nothing is waiting on this rule", 409)
    if (r.pending.by === s.constituentId) throw new ApiError("You asked for this. Someone else must approve it.", 403, "SOD_SELF_APPROVAL")
    if (!approve && note.trim().length < 5) throw new ApiError("Say why you're declining", 422)
    requireStepUp(s)
    const p = r.pending
    const from = r.mode
    if (approve) r.mode = p.mode
    r.pending = null
    save()
    notify(p.by, { title: approve ? `Rule ${r.key} is now ${MODE_LABEL[p.mode]}` : `Your change to rule ${r.key} was declined`, body: note.trim() || null, href: "/settings?tab=rules", tone: approve ? "good" : "bad" })
    await audit(s.constituentId, approve ? "pulse.rule_change_approved" : "pulse.rule_change_declined", r.key, `${from} → ${p.mode} · asked by ${nameOf(p.by)}`, note.trim() || null)
  },
  async savePolicy(patch: { sla?: Record<Severity, number>; maxAccountLocks?: number; maxBlockHours?: number; allowlist?: { cidr: string; label: string }[] }, reason: string) {
    await latency()
    const s = requireAal2()
    requireRole(s, "pulse.lead")
    if (reason.trim().length < 5) throw new ApiError("Say why the policy is changing", 422)
    if (patch.sla && Object.values(patch.sla).some((n) => !(n >= 1 && n <= 365))) throw new ApiError("Deadlines must be between 1 and 365 days", 422)
    if (patch.maxBlockHours !== undefined && !(patch.maxBlockHours >= 1 && patch.maxBlockHours <= 24)) throw new ApiError("Automatic blocks can last 1 to 24 hours", 422)
    if (patch.allowlist?.some((a) => !/^(\d{1,3}\.){3}\d{1,3}\/\d{1,2}$/.test(a.cidr) || a.label.trim().length < 2)) throw new ApiError("Each allowlist entry needs a range like 154.160.24.0/29 and a label", 422)
    requireStepUp(s)
    const d = load()
    Object.assign(d.policy, patch, { version: d.policy.version + 1, changedBy: s.constituentId, changedAt: nowIso() })
    save()
    notifyRole("pulse.analyst", { title: "Pulse policy changed", body: `${nameOf(s.constituentId)}: ${reason.trim()}`, href: "/settings", tone: "info" })
    await audit(s.constituentId, "pulse.policy_changed", `v${d.policy.version}`, Object.keys(patch).join(", "), reason.trim())
  },
  async setKillSwitch(on: boolean, reason: string) {
    await latency()
    const s = requireAal2()
    requireRole(s, "pulse.lead")
    if (reason.trim().length < 5) throw new ApiError("Say why", 422)
    requireStepUp(s)
    const d = load()
    d.policy.killSwitch = on
    save()
    notifyRole("pulse.responder", { title: on ? "Automatic blocking is OFF" : "Automatic blocking is back on", body: `${nameOf(s.constituentId)}: ${reason.trim()}`, href: "/blocks", tone: on ? "warn" : "good" })
    await audit(s.constituentId, "pulse.kill_switch", on ? "on" : "off", null, reason.trim())
  },

  // ── Devices ──
  async devices() { await latency(); const s = requireAal2(); tech(s); return clone(load().devices) },
  async markLost(id: string, reason: string) {
    await latency()
    const s = requireAal2()
    if (!has(s, "pulse.lead", "pulse.responder", "pulse.analyst")) throw new ApiError("Not allowed", 403)
    requireStepUp(s)
    const d = load()
    const dv = d.devices.find((x) => x.id === id)!
    dv.lostAt = nowIso()
    d.actions.unshift({ id: `ac-${Date.now().toString(36)}`, kind: "revoke_device", mode: "human", subject: `${dv.name} (${nameOf(dv.owner)})`, reason: reason.trim() || "Reported lost", rule: null, alertId: null, by: s.constituentId, startsAt: nowIso(), expiresAt: null, liftedBy: null, liftedAt: null, liftNote: null })
    save()
    notify(dv.owner, { title: `${dv.name} was signed out of every YPF app`, body: "Reported lost. Sign in again on a trusted device.", href: null, tone: "warn" })
    await audit(s.constituentId, "pulse.device_lost", dv.name, dv.apps.join(", "), reason.trim() || null)
  },
  async remindDevice(id: string) {
    await latency()
    const s = requireAal2()
    tech(s)
    const d = load()
    const dv = d.devices.find((x) => x.id === id)!
    notify(dv.owner, { title: `Please check your ${dv.kind}`, body: `${dv.name}: ${dv.check?.failed.join("; ") || "its security check is due"}. Open Settings → Security → My devices in your YPF app.`, href: null, tone: "info" })
  },

  // ── On-call, runbooks, access ──
  /** People who hold a Pulse role (pickers). */
  async runTeam() { await latency(); tech(requireAal2()); return DEMO_USERS.filter((u) => isTechnical(u.roles)).map((u) => ({ id: u.constituentId, name: u.fullName, email: u.email, roles: u.roles as string[] })) },
  async oncall() { await latency(); tech(requireAal2()); const d = load(); return clone({ weeks: d.oncall, runbooks: d.runbooks }) },
  async setWeek(weekStart: string, primary: string, backup: string) {
    await latency()
    const s = requireAal2()
    requireRole(s, "pulse.lead")
    if (primary === backup) throw new ApiError("Primary and backup must be different people", 422)
    const d = load()
    const w = d.oncall.find((x) => x.weekStart === weekStart)!
    Object.assign(w, { primary, backup })
    save()
    notify(primary, { title: "You're on call", body: `Week of ${new Date(weekStart).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`, href: "/oncall", tone: "info" })
  },
  async saveRunbook(slug: string, title: string, steps: string[], services?: string[]) {
    void services
    await latency()
    const s = requireAal2()
    if (!has(s, "pulse.lead", "pulse.analyst", "pulse.engineer")) throw new ApiError("Not allowed", 403)
    if (title.trim().length < 4 || !steps.filter((x) => x.trim()).length) throw new ApiError("Add a title and at least one step", 422)
    const d = load()
    const r = d.runbooks.find((x) => x.slug === slug)
    const clean = steps.map((x) => x.trim()).filter(Boolean)
    if (r) Object.assign(r, { title: title.trim(), steps: clean, updatedBy: s.constituentId, updatedAt: nowIso() })
    else d.runbooks.push({ slug: title.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""), title: title.trim(), services: [], steps: clean, updatedBy: s.constituentId, updatedAt: nowIso() })
    save()
  },
  async access() { await latency(); tech(requireAal2()); const d = load(); return clone({ accounts: d.adminAccounts, leavers: d.leavers }) },
  async setAccount(id: string, patch: { mfa?: "on" | "off" | "unknown"; holders?: string[] }) {
    await latency()
    const s = requireAal2()
    if (!has(s, "pulse.lead", "pulse.analyst")) throw new ApiError("Not allowed", 403)
    const d = load()
    const a = d.adminAccounts.find((x) => x.id === id)!
    Object.assign(a, patch, { reviewedAt: nowIso() })
    save()
    await audit(s.constituentId, "pulse.admin_account_reviewed", `${a.system} · ${a.account}`, JSON.stringify(patch))
  },
  /**
   * A leaver checklist built from what the person holds: their YPF app roles
   * (removed automatically), admin accounts in outside services, devices, and
   * a reminder to rotate shared keys they could see. With the backend this
   * runs on People's `hr.employee.leaving` event; here it can also be added by hand.
   */
  async addLeaver(personId: string, lastDay: string) {
    await latency()
    const s = requireAal2()
    if (!has(s, "pulse.lead", "pulse.analyst")) throw new ApiError("Analysts and the lead manage leavers", 403)
    const p = STAFF_DIRECTORY.find((x) => x.id === personId)
    if (!p) throw new ApiError("Choose someone from the YPF directory", 422)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(lastDay)) throw new ApiError("Choose their last day", 422)
    const d = load()
    if (d.leavers.some((l) => l.person === p.name && !l.closedAt)) throw new ApiError(`${p.name} already has an open checklist`, 409)
    const items: { label: string; done: boolean; by: string | null; at: string | null }[] = [{ label: `YPF app roles in ${p.apps.join(", ")} (removed automatically at the end of the last day)`, done: false, by: null, at: null }]
    for (const a of d.adminAccounts.filter((x) => x.holders.includes(p.id))) items.push({ label: `${a.system}: remove as ${a.account}${a.holders.length === 1 ? " (they're the only holder: add someone else first)" : ""}`, done: false, by: null, at: null })
    for (const dv of d.devices.filter((x) => x.owner === p.id && !x.lostAt)) items.push({ label: dv.ownership === "ypf" ? `${dv.name}: returned and wiped` : `${dv.name}: sign out of YPF apps and remove from the device list`, done: false, by: null, at: null })
    if (d.adminAccounts.some((x) => x.holders.includes(p.id))) items.push({ label: "Rotate shared keys and passwords they could see", done: false, by: null, at: null })
    d.leavers.unshift({ id: `lv-${Date.now().toString(36)}`, person: p.name, title: p.title, lastDay, items, closedAt: null })
    save()
    notifyRole("pulse.lead", { title: `Leaver: ${p.name}`, body: `Last day ${lastDay} · ${items.length} things to close`, href: "/access", tone: "info" }, s.constituentId)
    await audit(s.constituentId, "pulse.leaver_added", p.name, `last day ${lastDay} · ${items.length} items`)
  },
  async tickLeaver(id: string, index: number, done: boolean) {
    await latency()
    const s = requireAal2()
    if (!has(s, "pulse.lead", "pulse.analyst")) throw new ApiError("Not allowed", 403)
    const d = load()
    const l = d.leavers.find((x) => x.id === id)!
    Object.assign(l.items[index], { done, by: done ? s.constituentId : null, at: done ? nowIso() : null })
    l.closedAt = l.items.every((i) => i.done) ? nowIso() : null
    save()
  },

  // ── Board summary ──
  async summaries() {
    await latency()
    const s = requireAal2()
    if (!permsOf(s).has(P.SUMMARY_READ)) throw new ApiError("Not allowed", 403)
    const d = load()
    const month = new Date().toISOString().slice(0, 7)
    // Board and UMS oversight see published summaries only; the technical team sees drafts too.
    const boardView = !isTechnical(rolesOf(s.constituentId))
    const list = boardView ? d.summaries.filter((x) => x.publishedAt) : d.summaries
    const draft = d.summaries.find((x) => x.month === month) ?? draftSummary(d, month)
    return clone({ list, current: boardView && !draft.publishedAt ? null : draft })
  },
  async publishSummary(text: string, _month?: string) {
    await latency()
    const s = requireAal2()
    requireRole(s, "pulse.lead")
    if (text.trim().length < 80) throw new ApiError("The summary is too short for the board", 422)
    requireStepUp(s)
    const d = load()
    const month = new Date().toISOString().slice(0, 7)
    const draft = draftSummary(d, month)
    d.summaries = [{ ...draft, text: text.trim(), publishedBy: s.constituentId, publishedAt: nowIso() }, ...d.summaries.filter((x) => x.month !== month)]
    save()
    for (const u of DEMO_USERS.filter((x) => x.roles.some((r) => r === "pulse.board_viewer" || r === "core.board_member"))) notify(u.constituentId, { title: `YPF Pulse summary for ${monthName(month)}`, body: `Risk level: ${draft.riskLevel}`, href: "/summary", tone: "info" })
    await audit(s.constituentId, "pulse.summary_published", month, draft.riskLevel)
  },

  // ── Platform bits used by the shell ──
  async tasks(): Promise<PulseTask[]> {
    await latency()
    const s = requireAal2()
    if (!has(s, "pulse.lead", "pulse.analyst", "pulse.engineer", "pulse.responder")) return []
    const d = load()
    sweepReminders(d)
    const out: PulseTask[] = []
    const sec = permsOf(s).has(P.ALERTS_READ)
    for (const a of d.alerts.filter((x) => x.status === "new" && (sec || x.kind === "health"))) out.push({ id: a.id, kind: "ALERT", title: a.title, detail: a.kind === "health" ? "Health alert: acknowledge it" : "Security alert: triage it", href: `/alerts/${a.id}`, at: a.lastAt, tone: a.severity === "critical" || a.severity === "high" ? "bad" : "warn" })
    if (permsOf(s).has(P.RULES_MANAGE)) for (const r of d.rules.filter((x) => x.pending && x.pending.by !== s.constituentId)) out.push({ id: `rule-${r.id}`, kind: "RULE", title: `Rule ${r.key}: switch to ${MODE_LABEL[r.pending!.mode]}?`, detail: `${nameOf(r.pending!.by)}: ${r.pending!.reason}`, href: "/settings?tab=rules", at: r.pending!.at, tone: r.pending!.mode === "auto" || r.pending!.mode === "off" ? "warn" : "info" })
    for (const f of d.findings.filter((x) => x.owner === s.constituentId && ["open", "in_progress"].includes(x.status) && Date.parse(x.dueAt) - Date.now() < 3 * 86_400_000)) out.push({ id: f.id, kind: "FINDING", title: `${f.ref}: ${f.title}`, detail: Date.parse(f.dueAt) < Date.now() ? "Overdue" : `Due ${new Date(f.dueAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`, href: `/findings/${f.id}`, at: f.dueAt, tone: "warn" })
    if (has(s, "pulse.lead")) for (const f of d.findings.filter((x) => x.owner !== s.constituentId && ["open", "in_progress"].includes(x.status) && Date.parse(x.dueAt) < Date.now())) out.push({ id: `od-${f.id}`, kind: "FINDING", title: `Overdue: ${f.ref} (${firstName(f.owner)})`, detail: `${f.title} · ${Math.ceil((Date.now() - Date.parse(f.dueAt)) / 86_400_000)} days late`, href: `/findings/${f.id}`, at: f.dueAt, tone: "bad" })
    if (has(s, "pulse.lead", "pulse.analyst")) for (const l of d.leavers.filter((x) => !x.closedAt)) out.push({ id: l.id, kind: "LEAVER", title: `Leaver: ${l.person}`, detail: `${l.items.filter((i) => !i.done).length} access items to close`, href: "/access", at: l.lastDay, tone: "info" })
    for (const t of await respondMock.incidentTasksForMe()) out.push({ ...t, tone: t.kind === "INCIDENT" ? "bad" : "info" })
    return out
  },
  async notifications() { return myNotifications() },
  async markNotificationsRead(ids?: string[]) { await markRead(ids); save() },
  async auditLog() { await latency(); const s = requireAal2(); if (!permsOf(s).has(P.AUDIT)) throw new ApiError("Not allowed", 403); return auditLog() },
  async search(q = "") {
    await latency()
    const s = requireAal2()
    if (!has(s, "pulse.lead", "pulse.analyst", "pulse.engineer", "pulse.responder")) return []
    const d = load()
    const t = q.trim().toLowerCase()
    const hit = (x: { title: string; ref: string }) => !t || `${x.ref} ${x.title}`.toLowerCase().includes(t)
    return clone([...(await respondMock.searchRespond(q)),
      ...d.services.map((x) => ({ id: x.id, kind: "service" as const, title: x.name, ref: x.state, href: `/services/${x.id}` })),
      ...d.findings.map((x) => ({ id: x.id, kind: "finding" as const, title: `${x.ref} ${x.title}`, ref: x.severity, href: `/findings/${x.id}` })),
      ...d.alerts.map((x) => ({ id: x.id, kind: "alert" as const, title: x.title, ref: x.status, href: `/alerts/${x.id}` })),
    ].filter((x) => hit({ title: x.title, ref: x.ref ?? "" })))
  },
  async askGtai(question: string): Promise<{ text: string; rows?: [string, string][]; links?: { label: string; href: string }[]; followUps?: string[] }> {
    await latency()
    const s = requireAal2()
    tech(s)
    const d = load()
    const q = question.toLowerCase()
    if (/down|up\b|status|outage|working/.test(q)) {
      const bad = d.services.filter((x) => x.state !== "up")
      return { text: bad.length ? `**${bad.length} service${bad.length > 1 ? "s need" : " needs"} attention.** Everything else is up.` : "**Everything is up.**", rows: bad.map((x) => [x.name, x.state === "down" ? `Down since ${new Date(x.since).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}` : x.state === "degraded" ? `Slow: ${x.latencyMs.toLocaleString()} ms` : "Maintenance"]), links: bad.map((x) => ({ label: x.name, href: `/services/${x.id}` })), followUps: ["Who's on call?", "What changed today?"] }
    }
    if (/sms|credit|balance|quota|run out|email/.test(q)) {
      const rows = d.providers.map((p) => { const f = forecast(p); return [p.name, p.mode === "balance" && Number.isFinite(f.daysLeft) ? `${Math.floor(f.daysLeft)} days left` : f.used !== null ? `${Math.round((f.used ?? 0) * 100)}% used` : "ok"] as [string, string] })
      return { text: "Here's where credits and quotas stand. **SMS is the one to watch**: about a week left and the contract ends in 3 days.", rows, links: [{ label: "Credits and renewals", href: "/credits" }], followUps: ["What expires soon?"] }
    }
    if (/on.?call|who.*(call|duty)/.test(q)) {
      const w = d.oncall.find((x) => Date.parse(x.weekStart) <= Date.now() && Date.now() < Date.parse(x.weekStart) + 7 * 86_400_000) ?? d.oncall[0]
      return { text: `**${nameOf(w.primary)}** is on call this week; **${nameOf(w.backup)}** is the backup.`, links: [{ label: "On-call rota", href: "/oncall" }] }
    }
    if (/finding|vulnerab|weakness|fix|overdue|mine/.test(q)) {
      const open = d.findings.filter((f) => ["open", "in_progress", "fixed_pending_verify"].includes(f.status) && (has(s, "pulse.lead", "pulse.analyst", "pulse.responder") || f.owner === s.constituentId)).sort((a, b) => a.dueAt.localeCompare(b.dueAt))
      return { text: `**${open.length} open finding${open.length === 1 ? "" : "s"}.** Here are the most urgent:`, rows: open.slice(0, 5).map((f) => [`${f.ref} ${f.title}`, `${f.severity} · due ${new Date(f.dueAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`]), links: [{ label: "All findings", href: "/findings" }] }
    }
    if (/expir|renew|certificate|token/.test(q)) {
      const soon = [...d.expiries].sort((a, b) => a.expiresAt.localeCompare(b.expiresAt)).slice(0, 5)
      return { text: "Next to expire:", rows: soon.map((x) => [x.name, `${expiryDays(x.expiresAt)} days`]), links: [{ label: "Expiry calendar", href: "/credits#expiries" }] }
    }
    if (/changed|deploy|release/.test(q)) return { text: "Latest releases:", rows: d.deploys.slice(0, 5).map((x) => [`${x.app} · ${x.version}`, `${nameOf(x.actor)} · ${new Date(x.at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`]), links: [{ label: "Releases", href: "/releases" }] }
    if (/attack|block|blocked/.test(q)) {
      const active = d.actions.filter((a) => a.mode !== "dry_run" && !a.liftedAt && a.expiresAt && Date.parse(a.expiresAt) > Date.now())
      return { text: `**${active.length} active block${active.length === 1 ? "" : "s"}.** Automatic blocking is ${d.policy.killSwitch ? "**off** (kill switch)" : "on"}.`, rows: active.map((a) => [a.subject, a.reason]), links: [{ label: "Blocks", href: "/blocks" }] }
    }
    return { text: "I can tell you what's down, how credits and quotas stand, who's on call, your open findings, what expires soon, what was released, and what's been blocked. I explain; I never change anything.", followUps: ["What's down?", "How's the SMS credit?", "What are my findings?", "Who's on call?"] }
  },
}

const sevRank = (s: Severity) => ({ critical: 0, high: 1, medium: 2, low: 3 })[s]
const monthName = (m: string) => new Date(`${m}-01T12:00:00`).toLocaleDateString("en-GB", { month: "long", year: "numeric" })

function recover(d: PulseSeed, sv: Service, by: string) {
  sv.state = "up"; sv.since = nowIso(); sv.latencyMs = 610
  sv.latency = [...sv.latency.slice(1), 610]
  sv.checks = sv.checks.map((c) => (c.kind === "http" ? { ...c, ok: true, detail: "200 in 610 ms" } : c))
  for (const a of d.alerts.filter((x) => x.serviceId === sv.id && x.status !== "closed")) { a.status = "closed"; a.verdict = "true_positive"; a.notes.push({ at: nowIso(), by: "system", text: `${sv.name} recovered: 2 checks passed` }) }
  const post = d.statusPosts.find((p) => p.services.includes(sv.id) && p.state !== "resolved")
  void post
  notifyRole("pulse.responder", { title: `${sv.name} is back up`, body: `Recovered after a restart by ${firstName(by)}`, href: `/services/${sv.id}`, tone: "good" })
}

function sameNet(cidr: string, ip: string) {
  const [base, bits] = cidr.split("/")
  const toN = (x: string) => x.split(".").reduce((n, o) => n * 256 + Number(o), 0)
  const mask = Number(bits ?? 32)
  const target = ip.split("/")[0]
  const span = 2 ** (32 - mask)
  return Math.floor(toN(target) / span) === Math.floor(toN(base) / span)
}

function draftSummary(d: PulseSeed, month: string): BoardSummary {
  const open = d.findings.filter((f) => ["open", "in_progress", "fixed_pending_verify"].includes(f.status))
  const closedOnTime = d.findings.filter((f) => f.status === "closed")
  const uptime = (d.services.reduce((n, s) => n + s.days.reduce<number>((a, b) => a + (b ?? 100), 0) / s.days.length, 0) / d.services.length).toFixed(2)
  const blocked = d.alerts.filter((a) => a.kind === "security").reduce((n, a) => n + a.count, 0) + 1240
  const level = riskLevel(d) as "Low" | "Guarded" | "Elevated" | "High"
  const metrics = { uptime: `${uptime}%`, outages: d.alerts.filter((a) => a.rule === "Down").length, criticalOpen: open.filter((f) => f.severity === "critical").length, highOpen: open.filter((f) => f.severity === "high").length, onTime: `${closedOnTime.length ? 100 : 0}%`, blocked, incidents: 0, devices: `${Math.round((d.devices.filter((x) => x.check?.passed && Date.parse(x.check.expiresAt) > Date.now() && !x.lostAt).length / d.devices.filter((x) => !x.lostAt).length) * 100)}%` }
  const text = `YPF's systems were up ${metrics.uptime} of the time in ${monthName(month)}. UMS had a short outage this week; the team was alerted within 2 minutes and staff were kept informed on the status page.\n\n${metrics.criticalOpen} critical and ${metrics.highOpen} high-risk weaknesses are open, all with an owner and a deadline. The critical one is an old test key found in our code, which is being replaced. Overall risk level: **${level}**.\n\n${blocked.toLocaleString()} automated attack attempts were blocked without anyone being affected. ${metrics.devices} of staff devices used for YPF work pass their security check.\n\n**What we need from the board:** approve the budget for an external security test in Q1, and remind staff to register their phones.`
  return { month, riskLevel: level, metrics, text, publishedBy: null, publishedAt: null }
}
