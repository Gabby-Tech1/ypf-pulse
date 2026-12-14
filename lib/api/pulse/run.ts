/** YPF Pulse API mode: run (service health, credits and renewals, jobs and backups, releases, on-call, runbooks). */
import { ApiError } from "../../api-error"
import { del, get, post, put } from "../http"
import type { Pulse } from "../pulse-api"
import { rememberNames } from "./names"
import { securityApi } from "./security"
import type { Finding, Service } from "../../pulse/types"

type Team = { id: string; name: string; email: string; roles: string[] }
let teamAt = 0
/** Learns staff names (owners, on-call, who posted) so screens show people, not ids. */
async function learnPeople(): Promise<Team[]> {
  const t = await get<Team[]>("/run/team")
  teamAt = Date.now()
  rememberNames(Object.fromEntries(t.map((p) => [p.id, p.name])))
  return t
}
const people = async () => { if (Date.now() - teamAt > 5 * 60_000) await learnPeople().catch(() => undefined) }

type Forecast = { avg: number; daysLeft: number | null; used: number | null; projected: number | null; level: "ok" | "warn" | "critical" | "unknown" }
const provider = (p: Record<string, unknown> & { f: Forecast }) => ({ ...p, f: { ...p.f, daysLeft: p.f.daysLeft ?? Infinity } })

const OPEN = (s: string) => s !== "closed"
const sevOf = (f: Finding[]) => {
  const open = f.filter((x) => ["open", "in_progress", "fixed_pending_verify"].includes(x.status))
  const crit = open.filter((x) => x.severity === "critical").length
  const high = open.filter((x) => x.severity === "high").length
  const overdue = open.filter((x) => Date.parse(x.dueAt) < Date.now()).length
  return { open, crit, high, overdue, level: crit > 1 || (crit && overdue) ? "High" : crit || high > 3 ? "Elevated" : high || overdue ? "Guarded" : "Low" } as const
}

export const runApi: Partial<Pulse> = {
  async overview() {
    await people()
    const [run, alerts, findings, actions, rules] = await Promise.all([
      get<Record<string, unknown> & { services: unknown[]; providers: (Record<string, unknown> & { f: Forecast })[]; deploys: { actor: string }[] }>("/overview"),
      securityApi.alerts ? securityApi.alerts().catch(() => []) : Promise.resolve([]),
      securityApi.findings ? securityApi.findings().catch(() => []) : Promise.resolve([]),
      securityApi.actions ? securityApi.actions().catch(() => []) : Promise.resolve([]),
      securityApi.rules ? securityApi.rules().catch(() => null) : Promise.resolve(null),
    ])
    for (const d of run.deploys) rememberNames({ [d.actor]: d.actor })
    const sev = sevOf(findings as Finding[])
    const rank = { critical: 0, high: 1, medium: 2, low: 3 } as const
    const openAlerts = (alerts as { status: string; severity: keyof typeof rank; lastAt: string; kind: string; count: number }[]).filter((a) => OPEN(a.status)).sort((a, b) => rank[a.severity] - rank[b.severity] || b.lastAt.localeCompare(a.lastAt))
    return {
      ...run, providers: run.providers.map(provider), alerts: openAlerts,
      findings: { open: sev.open.length, critical: sev.crit, high: sev.high, overdue: sev.overdue, mine: 0 },
      activeBlocks: (actions as { mode: string; liftedAt: string | null; expiresAt: string | null }[]).filter((a) => a.mode !== "dry_run" && !a.liftedAt && a.expiresAt && Date.parse(a.expiresAt) > Date.now()).length,
      blocked24h: openAlerts.filter((a) => a.kind === "security").reduce((n, a) => n + a.count, 0),
      killSwitch: !!(rules as { policy?: { killSwitch?: boolean } } | null)?.policy?.killSwitch,
      riskLevel: sev.level === "Low" && (run.services as { state: string }[]).some((x) => x.state === "down") ? "Guarded" : sev.level,
    } as never
  },

  async services() { await people(); return get("/services") },
  async service(id: string) {
    await people()
    const d = await get<{ service: Service; alerts: unknown[] } & Record<string, unknown>>(`/services/${id}`)
    const all = securityApi.alerts ? await securityApi.alerts().catch(() => []) : []
    const mine = (all as { serviceId: string | null }[]).filter((a) => a.serviceId === id || a.serviceId === d.service.key)
    return { ...d, alerts: mine } as never
  },
  checkNow: (id: string) => post(`/services/${id}/check`),
  async postStatus(input, postId) {
    if (postId) await post(`/status/posts/${postId}/updates`, { state: input.state, body: input.body })
    else await post("/status/posts", { title: input.title, state: input.state, services: input.services, body: input.body, public: !!input.public })
  },
  async addMaintenance(input) { await post("/maintenance", input) },
  async removeMaintenance(id: string) { await del(`/maintenance/${id}`) },

  async credits() {
    await people()
    const d = await get<{ providers: (Record<string, unknown> & { f: Forecast })[]; expiries: unknown[] }>("/credits")
    return { providers: d.providers.map(provider), expiries: d.expiries } as never
  },
  async recordTopup(id: string, units: number, amount: string) { await post(`/providers/${id}/topups`, { units, amount: Number(amount.replace(/[^\d.]/g, "")) || null }) },
  async requestTopup(id: string, amount: string) { return (await post<{ ref: string }>(`/providers/${id}/request-topup`, { amount })).ref },
  async saveThresholds(id: string, warnDays: number, criticalDays: number, limits) { await put(`/providers/${id}/thresholds`, { warnDays, criticalDays, ...limits }) },
  async addExpiry(input) { await post("/expiries", { kind: input.kind, name: input.name, owner: input.owner || null, expiresAt: input.expiresAt, note: input.note }) },
  async renewExpiry(id: string, newDate: string) { await post(`/expiries/${id}/renew`, { expiresAt: newDate }) },

  async jobs() { await people(); return get("/jobs") },
  async retryJob(id: string) { await post(`/jobs/failed/${id}/retry`) },
  async recordDrill(minutes: number, ok: boolean, note: string) { await post("/jobs/drills", { minutes, ok, note }) },
  runHeartbeat: (key: string) => post(`/jobs/heartbeats/${encodeURIComponent(key)}/run`),

  async releases() {
    await people()
    const d = await get<{ deploys: { actor: string }[] }>("/releases")
    for (const x of d.deploys) rememberNames({ [x.actor]: x.actor })
    return d as never
  },

  async oncall() {
    await people()
    const d = await get<{ weeks: { weekStart: string; primary: string | null; backup: string | null }[]; runbooks: unknown[] }>("/oncall")
    return { weeks: d.weeks.map((w) => ({ weekStart: w.weekStart, primary: w.primary ?? "", backup: w.backup ?? "" })), runbooks: d.runbooks } as never
  },
  async setWeek(weekStart: string, primary: string, backup: string) {
    if (!primary || !backup) throw new ApiError("Choose both a primary and a backup for the week.", 422)
    await put(`/oncall/weeks/${weekStart}`, { primary, backup })
  },
  async saveRunbook(slug: string, title: string, steps: string[], services?: string[]) { await put("/runbooks", { slug, title, steps, services: services ?? [] }) },
  runTeam: () => learnPeople() as never,
}
