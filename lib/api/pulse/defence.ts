/**
 * YPF Pulse API mode: defence (alerts, blocks, rules and policy, devices, access). Same functions and shapes as the
 * demo; the backend returns ids plus a `people` map, which is remembered here so screens can show names.
 */
import { get, patch, post, put, del } from "../http"
import type { Pulse } from "../pulse-api"
import type { Action, AdminAccount, Alert, Device, Leaver, Policy, Rule, RuleMode, Runbook, Severity } from "../../pulse/types"
import { rememberNames } from "./names"

type People = { people?: Record<string, string> }
const named = <T extends People>(r: T): T => (rememberNames(r.people), r)
const sys = (id: string | null) => id ?? "system"
const fixAlert = (a: Alert & { notes: { by: string | null }[] }): Alert => ({ ...a, notes: a.notes.map((n) => ({ ...n, by: sys(n.by) })) })

export const defenceApi: Partial<Pulse> = {
  async alerts() {
    const r = named(await get<{ alerts: Alert[] } & People>("/alerts"))
    return r.alerts.map((a) => fixAlert(a as never))
  },
  async alert(id: string) {
    const r = named(await get<{ alert: Alert; actions: Action[]; runbook: Runbook | null; rule: { key: string; title: string; mode: RuleMode } | null } & People>(`/alerts/${id}`))
    return { alert: fixAlert(r.alert as never), actions: r.actions, runbook: r.runbook, rule: r.rule as unknown as Rule | null }
  },
  async ackAlert(id: string) { await post(`/alerts/${id}/ack`) },
  async noteAlert(id: string, text: string) { await post(`/alerts/${id}/notes`, { text }) },
  async closeAlert(id: string, verdict: "true_positive" | "benign" | "false_positive", note: string) { await post(`/alerts/${id}/close`, { verdict, note }) },

  async actions() {
    const r = named(await get<{ actions: Action[] } & People>("/actions"))
    return r.actions
  },
  async lift(id: string, note: string) { await post(`/actions/${id}/lift`, { note }) },
  async extend(id: string, hours: number) { await post(`/actions/${id}/extend`, { hours }) },
  async takeAction(kind: Action["kind"], subject: string, reason: string, hours = 1) {
    return post<Action>("/actions", { kind, subject, reason, hours })
  },
  async pickers() {
    const r = await get<Awaited<ReturnType<Pulse["pickers"]>>>("/pickers")
    rememberNames(Object.fromEntries(r.people.map((p) => [p.id, p.name])))
    return r
  },

  async rules() {
    const r = named(await get<{ rules: (Rule & { pending: { by: string } | null })[]; policy: Policy } & People>("/rules"))
    return { rules: r.rules as Rule[], policy: r.policy }
  },
  async setRuleMode(id: string, mode: RuleMode, reason = "") {
    const r = await patch<"requested" | "changed">(`/rules/${id}`, { mode, reason })
    return r
  },
  async decideRuleChange(id: string, approve: boolean, note = "") { await post(`/rules/${id}/decision`, { approve, note }) },
  async savePolicy(p: { sla?: Record<Severity, number>; maxAccountLocks?: number; maxBlockHours?: number; allowlist?: { cidr: string; label: string }[] }, reason: string) { await put("/policy", { ...p, reason }) },
  async setKillSwitch(on: boolean, reason: string) { await put("/policy/kill-switch", { on, reason }) },

  async devices() {
    const r = named(await get<{ devices: Device[] } & People>("/devices"))
    return r.devices
  },
  async markLost(id: string, reason: string) { await post(`/devices/${id}/lost`, { reason: reason.trim() || "Reported lost" }) },
  async remindDevice(id: string) { await post(`/devices/${id}/remind`) },

  async access() {
    const r = named(await get<{ accounts: AdminAccount[]; leavers: Leaver[] } & People>("/access"))
    return { accounts: r.accounts, leavers: r.leavers }
  },
  async setAccount(id: string, p: { mfa?: "on" | "off" | "unknown"; holders?: string[] }) { await patch(`/access/accounts/${id}`, p) },
  async addLeaver(personId: string, lastDay: string) { await post("/access/leavers", { personId, lastDay }) },
  async tickLeaver(id: string, index: number, done: boolean) { await post(`/access/leavers/${id}/tick`, { index, done }) },
}

// ── Beyond the demo: what the real backend adds ─────────────────────────────
export interface Simulation { ruleKey: string; days: number; dataSince: string | null; total: number; wouldAct: number; subjects: { subject: string; count: number; firstAt: string; actionable: boolean }[]; perDay: { day: string; matches: number }[]; note: string }
export interface Holder { id: string; name: string; email: string | null; mfa: "on" | "off"; lastSignIn: string | null; dormant: boolean; roles: { assignmentId: string; role: string; label: string; module: string; validUntil: string | null; expired: boolean }[]; sod: { roles: string[]; reason: string }[]; flags: string[] }
export interface AccessOverview { holders: Holder[]; summary: { people: number; grants: number; noMfa: number; dormant: number; expiredGrants: number; overPrivileged: number; sodConflicts: number }; note: string }
export interface ReviewRow { id: string; title: string; status: "open" | "closed"; dueAt: string; total: number; decided: number; toRemove: number; overdue: boolean }
export interface ReviewItem { id: string; personId: string; person: string; role: string; label: string; decision: "keep" | "remove" | null; note: string | null; applied: boolean; mfa: boolean | null; lastSignIn: string | null }
export interface TimelineEvent { at: string; kind: string; title: string; detail: string; tone: "info" | "warn" | "bad" | "good" }

export const defenceExtras = {
  simulateRule: (key: string, params?: Record<string, number>) => post<Simulation>(`/rules/${key}/simulate`, { params }),
  setRuleParams: (key: string, params: Record<string, number>, reason: string) => patch<"requested" | "changed">(`/rules/${key}`, { params, reason }),
  accessHolders: () => get<AccessOverview>("/access/holders"),
  reviews: () => get<ReviewRow[]>("/access/reviews"),
  openReview: (title: string, dueDays: number) => post<ReviewRow>("/access/reviews", { title, dueDays }),
  review: async (id: string) => { const r = await get<{ review: ReviewRow; items: ReviewItem[]; people: Record<string, string> }>(`/access/reviews/${id}`); rememberNames(r.people); return r },
  decideReviewItem: (id: string, decision: "keep" | "remove", note: string) => post(`/access/reviews/items/${id}/decision`, { decision, note }),
  closeReview: (id: string) => post<{ removed: number; undecided: number }>(`/access/reviews/${id}/close`),
  timeline: (kind: "ip" | "account", subject: string) => get<{ events: TimelineEvent[] }>("/timeline", { kind, subject }),
  digest: () => get<{ text: string; generatedAt: string } | null>("/digest"),
  addAdminAccount: (system: string, account: string, holders: string[], mfa: "on" | "off" | "unknown") => post("/access/accounts", { system, account, holders, mfa }),
  removeAdminAccount: (id: string) => del(`/access/accounts/${id}`),
}
