/** YPF Pulse API mode: respond (incidents, playbooks, posture, summary, inbox, audit, search, assistant, outside reports). */
import { del, get, patch, post, put } from "../http"
import type { Pulse } from "../pulse-api"
import type { AppNotification, AuditEvent } from "../../types"
import type { BoardSummary, PulseTask, Tone } from "../../pulse/types"
import type { Disclosure, IncidentDetail, IncidentItem, Integration, NotifyKind, NotifyPrefs, Playbook, PostureData, SearchHit, TeamMember } from "../../pulse/respond-types"

const TASK_TONE: Record<string, Tone> = { ALERT: "warn", FINDING: "warn", INCIDENT: "bad", INCIDENT_TASK: "info", INCIDENT_REVIEW: "warn", SUMMARY: "info", RULE: "info" }
interface SummaryDto { month: string; riskLevel: BoardSummary["riskLevel"]; metrics: Record<string, number | string>; text: string; publishedBy: string | null; publishedByName: string | null; publishedAt: string | null; aiDrafted: boolean; draft: boolean; metricSources: Record<string, string>; notMeasured: string[]; riskBasis: string | null; aiNote?: string | null }
const toSummary = (s: SummaryDto): BoardSummary => ({ month: s.month, riskLevel: s.riskLevel, metrics: s.metrics, text: s.text, publishedBy: s.publishedBy, publishedAt: s.publishedAt, publishedByName: s.publishedByName, aiDrafted: s.aiDrafted, metricSources: s.metricSources, notMeasured: s.notMeasured, riskBasis: s.riskBasis, aiNote: s.aiNote })
const qs = (p: Record<string, string | undefined>) => p
const month = () => new Date().toISOString().slice(0, 7)

export const respondApi: Partial<Pulse> = {
  // Incidents
  incidents: (f = {}) => get<IncidentItem[]>("/incidents", qs({ status: f.status, q: f.q })),
  incident: (id) => get<IncidentDetail>(`/incidents/${id}`),
  openIncident: (input) => post<{ id: string }>("/incidents", input),
  updateIncident: async (id, p) => void (await patch(`/incidents/${id}`, p)),
  moveIncident: async (id, to, note) => void (await post(`/incidents/${id}/status`, { to, note: note || undefined })),
  addIncidentNote: async (id, text) => void (await post(`/incidents/${id}/notes`, { text })),
  addIncidentLink: async (id, l) => void (await post(`/incidents/${id}/links`, l)),
  removeIncidentLink: async (id, linkId) => void (await del(`/incidents/${id}/links/${linkId}`)),
  addIncidentTask: async (id, t) => void (await post(`/incidents/${id}/tasks`, t)),
  updateIncidentTask: async (id, taskId, p) => void (await patch(`/incidents/${id}/tasks/${taskId}`, p)),
  attachPlaybook: async (id, key) => void (await post(`/incidents/${id}/playbooks`, { key })),
  postIncidentUpdate: (id, u) => post(`/incidents/${id}/comms`, u),
  saveIncidentReview: async (id, r) => void (await put(`/incidents/${id}/review`, r)),
  draftIncidentReview: async (id) => ({ ...(await post<{ whatHappened: string; impact: string; wentWell: string; toChange: string; followUps: { title: string; kind: "task" | "finding" }[] }>(`/incidents/${id}/review/draft`)), aiDrafted: true }),
  publishIncidentReview: async (id) => void (await post(`/incidents/${id}/review/publish`)),
  exportIncident: (id) => get(`/incidents/${id}/export`),
  startGameDay: (playbook) => post<{ id: string }>("/incidents/game-day", { playbook }),
  playbooks: () => get<Playbook[]>("/playbooks"),
  savePlaybook: async (key, p) => void (await put(`/playbooks/${key}`, p)),
  team: () => get<TeamMember[]>("/people"),
  postureFacts: () => get<PostureData>("/posture/facts"),
  integrations: () => get<Integration[]>("/integrations"),

  // Outside reports
  disclosures: () => get<Disclosure[]>("/disclosures"),
  handleDisclosure: (id, action, note) => patch(`/disclosures/${id}`, { action, note: note || undefined }),

  // Board summary
  async summaries() {
    const r = await get<{ list: SummaryDto[]; current: SummaryDto | null }>("/summaries")
    return { list: r.list.map(toSummary), current: r.current ? toSummary(r.current) : null }
  },
  draftSummary: (m, useAi) => post<{ aiNote: string | null; text: string; aiDrafted: boolean }>(`/summaries/${m}/draft`, { useAi }),
  async publishSummary(text: string, m: string = month()) { await post(`/summaries/${m}/publish`, { text }) },

  // Inbox, audit, search, assistant
  async tasks() { return (await get<Omit<PulseTask, "tone">[]>("/tasks")).map((t) => ({ ...t, tone: TASK_TONE[t.kind] ?? "info" })) as PulseTask[] },
  notifications: () => get<AppNotification[]>("/notifications"),
  markNotificationsRead: async (ids) => void (await post("/notifications/read", { ids })),
  notifyKinds: () => get<{ kinds: NotifyKind[]; prefs: NotifyPrefs }>("/notify-prefs"),
  setNotifyPrefs: async (prefs) => void (await put("/notify-prefs", prefs)),
  async auditLog() {
    const r = await get<{ events: AuditEvent[]; names: Record<string, string> }>("/audit")
    return r.events.map((e) => ({ ...e, actor: r.names[e.actor] ?? (e.actor === "system" ? "Pulse (automatic)" : "Someone") }))
  },
  search: (q = "") => (q.trim().length < 2 ? Promise.resolve([]) : get<SearchHit[]>("/search", { q }).then((r) => r.map((h) => ({ ...h, ref: h.ref ?? "" })))),
  askGtai: (question) => post("/gtai/ask", { question }),
}
