/**
 * In-browser stand-in for the respond area (incidents, playbooks, posture, outside reports, integrations).
 * Same rules as the backend: Sev 1 only by the lead or a responder, stages move in order, going back needs a reason,
 * a Sev 1 or 2 closes only after its review is published, a game day never reaches the status page.
 */
import { ApiError } from "../api-error"
import { DEFAULT_PLAYBOOKS } from "../pulse/playbook-defaults"
import { STAGES, STAGE_LABEL, type Disclosure, type FollowUp, type IncidentDetail, type IncidentEvent, type IncidentItem, type IncidentLink, type IncidentReview, type IncidentStage, type IncidentTask, type Integration, type NotifyPrefs, type OpenIncidentInput, type Playbook, type PostureData, type ReviewInput, type TeamMember } from "../pulse/respond-types"
import { audit, has, latency, notifyRole, requireAal2, type MockSession } from "./core"
import { DEMO_USERS, nameOf } from "./seed"

const KEY = "ypf-pulse.respond.v1"
const H = 3_600_000
const ago = (ms: number) => new Date(Date.now() - ms).toISOString()
interface Inc extends Omit<IncidentDetail, "tasks" | "taskList" | "ref" | "commander" | "openedBy"> { n: number; taskList: IncidentTask[]; commander: string | null; openedBy: string | null }
interface Store { incidents: Inc[]; playbooks: Playbook[]; disclosures: Disclosure[]; prefs: Record<string, NotifyPrefs>; seq: number }
let db: Store | null = null
const save = () => { try { window.localStorage.setItem(KEY, JSON.stringify(db)) } catch { /* private mode */ } }
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T
const id = () => crypto.randomUUID()
const ev = (kind: IncidentEvent["kind"], by: string, text: string, at = new Date().toISOString()): IncidentEvent => ({ id: id(), at, kind, by, text, data: {} })
const refOf = (n: number) => `INC-${String(n).padStart(4, "0")}`
const task = (title: string, extra: Partial<IncidentTask> = {}): IncidentTask => ({ id: id(), title, detail: "", ownerId: null, owner: null, dueAt: null, source: "manual", playbook: null, step: null, needsPin: false, done: false, doneAt: null, doneBy: null, ...extra })

function seed(): Store {
  const pbs: Playbook[] = DEFAULT_PLAYBOOKS.map((p) => ({ key: p.key, title: p.title, description: p.description, alertKinds: p.alertKinds, steps: p.steps, version: 1, updatedBy: null, updatedAt: ago(30 * 24 * H) }))
  const base = (n: number, o: Partial<Inc>): Inc => ({ n, id: id(), title: "", summary: "", severity: "sev2", status: "detect", category: "security", drill: false, commanderId: null, commander: null, openedBy: "Efe Agyemang", services: [], personalData: false, openedAt: ago(H), startedAt: null, triagedAt: null, containedAt: null, recoveredAt: null, closedAt: null, links: [], events: [], taskList: [], playbooks: [], review: null, reviewRequired: true, statusPageConnected: true, findingsConnected: true, ...o })
  const outage = base(2, { title: "UMS is not loading", summary: "UMS stopped answering. Finance, People and Studio are fine.", status: "contain", category: "outage", commanderId: "u-efe", commander: "Efe Agyemang", services: ["UMS"], openedAt: ago(1.5 * H), startedAt: ago(1.7 * H), triagedAt: ago(1.4 * H), containedAt: ago(0.5 * H) })
  outage.links = [{ id: id(), kind: "service", refId: "s-ums", label: "UMS (web)", href: "/services/s-ums", meta: {}, addedBy: "Efe Agyemang", addedAt: ago(1.4 * H) }]
  outage.events = [ev("opened", "u-efe", "Incident opened: SEV2 · UMS is not loading", outage.openedAt), ev("status", "u-efe", "Moved to Contain: the web process was restarted", ago(0.5 * H)), ev("comms", "u-efe", "Posted to the status page (investigating): UMS isn't loading. The team is on it.", ago(1.3 * H))]
  outage.taskList = [task("Check the last release for the cause", { owner: "Kojo Antwi", ownerId: "u-kojoa" }), task("Confirm the restart held for ten minutes")]
  const leak = base(1, { title: "Test API key found in a public repo", severity: "sev2", status: "closed", commanderId: "u-yawb", commander: "Yaw Boakye", openedAt: ago(20 * 24 * H), startedAt: ago(21 * 24 * H), triagedAt: ago(20 * 24 * H), containedAt: ago(19.9 * 24 * H), recoveredAt: ago(19.8 * 24 * H), closedAt: ago(15 * 24 * H), playbooks: ["leaked-secret"] })
  leak.events = [ev("opened", "u-yawb", "Incident opened: SEV2 · Test API key found in a public repo", leak.openedAt), ev("status", "u-yawb", "Closed", leak.closedAt!)]
  leak.taskList = pbs[1].steps.map((s, i) => task(s.text, { source: "playbook", playbook: "leaked-secret", step: i + 1, done: true, doneAt: leak.recoveredAt, doneBy: "Kojo Antwi", needsPin: s.needsPin }))
  leak.review = { whatHappened: "A test key for the SMS provider was committed by mistake and found by the scanner two days later.", impact: "No misuse was found in the provider's logs.", wentWell: "The scanner caught it and the key was replaced the same day.", toChange: "Add a check before code is pushed.", followUps: [{ title: "Add a pre-commit secret check", kind: "task", ownerId: null, createdRef: "task" }], aiDrafted: false, updatedBy: "Yaw Boakye", updatedAt: leak.closedAt!, publishedBy: "Yaw Boakye", publishedAt: leak.closedAt }
  return { incidents: [outage, leak], playbooks: pbs, disclosures: [{ id: id(), ref: "VD-0001", receivedAt: ago(2 * 24 * H), subject: "Sign-in page redirects to any site", description: "The next= parameter on the sign-in page accepts any address, so a link could send people to a look-alike site after signing in.", affected: "ypfafrica.org/login", contact: "researcher@example.org", status: "new", findingRef: null, handledBy: null, handledAt: null, note: null }], prefs: {}, seq: 3 }
}
function load(): Store {
  if (db) return db
  try { const raw = window.localStorage.getItem(KEY); db = raw ? (JSON.parse(raw) as Store) : null } catch { db = null }
  if (!db) { db = seed(); save() }
  return db
}
export const resetRespondMock = () => { db = seed(); save() }

const tech = (s: MockSession) => { if (!has(s, "pulse.lead", "pulse.analyst", "pulse.engineer", "pulse.responder")) throw new ApiError("This is for the technical team.", 403) }
const manage = (s: MockSession) => { if (!has(s, "pulse.lead", "pulse.analyst", "pulse.responder")) throw new ApiError("Running incidents is for the lead, analysts and on-call responders.", 403) }
const find = (i: string) => { const x = load().incidents.find((v) => v.id === i); if (!x) throw new ApiError("Incident not found", 404); return x }
const item = (x: Inc): IncidentItem => ({ ...x, ref: refOf(x.n), tasks: { open: x.taskList.filter((t) => !t.done).length, done: x.taskList.filter((t) => t.done).length } })
const detail = (x: Inc): IncidentDetail => ({ ...x, ...item(x), taskList: x.taskList, reviewRequired: !x.drill && x.severity !== "sev3" })
const open = (x: Inc) => x.status !== "closed"
const notClosed = (x: Inc) => { if (!open(x)) throw new ApiError(`${refOf(x.n)} is closed. Ask the lead to reopen it to change it.`, 409) }
const TECHNICAL = /\b(\d{1,3}\.){3}\d{1,3}\b|stack ?trace|exception|ECONN|postgres|redis|\bv?\d+\.\d+\.\d+\b|:\d{4}\b|password|api[ -]?key|token/i

export const respondMock = {
  async incidents(f: { status?: string; q?: string } = {}): Promise<IncidentItem[]> {
    await latency(); const s = requireAal2(); tech(s)
    const mine = (x: Inc) => has(s, "pulse.lead", "pulse.analyst", "pulse.responder") || x.commanderId === s.constituentId || x.taskList.some((t) => t.ownerId === s.constituentId)
    return clone(load().incidents.filter(mine).filter((x) => (!f.status ? true : f.status === "open" ? open(x) : x.status === f.status)).filter((x) => !f.q || `${refOf(x.n)} ${x.title}`.toLowerCase().includes(f.q.toLowerCase())).sort((a, b) => b.openedAt.localeCompare(a.openedAt)).map(item))
  },
  async incident(i: string): Promise<IncidentDetail> { await latency(); tech(requireAal2()); return clone(detail(find(i))) },
  async openIncident(input: OpenIncidentInput): Promise<{ id: string }> {
    await latency(); const s = requireAal2(); manage(s)
    if (input.title.trim().length < 4) throw new ApiError("Give the incident a short title", 400)
    if (input.severity === "sev1" && !has(s, "pulse.lead", "pulse.responder")) throw new ApiError("Only the lead or an on-call responder opens a Sev 1.", 403)
    const d = load(); const cmd = input.commanderId ?? s.constituentId
    const x: Inc = { n: d.seq++, id: id(), title: input.title.trim(), summary: input.summary ?? "", severity: input.severity, status: "detect", category: input.category ?? "security", drill: false, commanderId: cmd, commander: nameOf(cmd), openedBy: nameOf(s.constituentId), services: input.services ?? [], personalData: input.personalData ?? false, openedAt: new Date().toISOString(), startedAt: input.startedAt ?? null, triagedAt: null, containedAt: null, recoveredAt: null, closedAt: null, links: (input.links ?? []).map((l) => ({ id: id(), kind: l.kind, refId: l.refId, label: l.label, href: l.href ?? null, meta: (l.alertKind ? { alertKind: l.alertKind } : {}) as Record<string, string>, addedBy: nameOf(s.constituentId), addedAt: new Date().toISOString() })), events: [ev("opened", s.constituentId, `Incident opened: ${input.severity.toUpperCase()} · ${input.title.trim()}`)], taskList: [], playbooks: [], review: null, reviewRequired: true, statusPageConnected: true, findingsConnected: true }
    d.incidents.unshift(x)
    if (input.playbook) attach(x, input.playbook, s)
    save(); await audit(s.constituentId, "pulse.incident.opened", refOf(x.n), `${x.severity} · ${x.title}`)
    notifyRole("pulse.lead", { title: `${x.severity.toUpperCase()}: ${x.title}`, body: `${refOf(x.n)} opened`, href: `/incidents/${x.id}`, tone: "bad" }, s.constituentId)
    return { id: x.id }
  },
  async updateIncident(i: string, p: Partial<Pick<IncidentItem, "title" | "summary" | "severity" | "category" | "commanderId" | "services" | "personalData" | "startedAt">>) {
    await latency(); const s = requireAal2(); manage(s); const x = find(i); notClosed(x)
    if (p.severity === "sev1" && x.severity !== "sev1" && !has(s, "pulse.lead", "pulse.responder")) throw new ApiError("Only the lead or an on-call responder raises an incident to Sev 1.", 403)
    Object.assign(x, p); if (p.commanderId) x.commander = nameOf(p.commanderId)
    x.events.push(ev("system", s.constituentId, `Changed: ${Object.keys(p).join(", ")}`)); save(); await audit(s.constituentId, "pulse.incident.updated", refOf(x.n), Object.keys(p).join(", "))
  },
  async moveIncident(i: string, to: IncidentStage, note?: string) {
    await latency(); const s = requireAal2(); manage(s); const x = find(i); const a = STAGES.indexOf(x.status), b = STAGES.indexOf(to)
    if (a === b) throw new ApiError(`Already at ${STAGE_LABEL[x.status]}.`, 409)
    if (to === "closed") {
      if (x.commanderId !== s.constituentId && !has(s, "pulse.lead")) throw new ApiError("Only the commander or the lead closes an incident.", 403)
      if (!["recover", "review"].includes(x.status)) throw new ApiError("Move it to recovered before closing it.", 409)
      if (!x.drill && x.severity !== "sev3" && !x.review?.publishedAt) throw new ApiError(`A ${x.severity === "sev1" ? "Sev 1" : "Sev 2"} incident is closed only after its review is published.`, 409)
      x.status = "closed"; x.closedAt = new Date().toISOString(); x.recoveredAt ??= x.closedAt
    } else {
      if (x.status === "closed") { if (!has(s, "pulse.lead")) throw new ApiError("Only the lead reopens a closed incident.", 403); if (!note?.trim()) throw new ApiError("Say why it is being reopened.", 422); x.closedAt = null }
      else if (b < a && !note?.trim()) throw new ApiError("Say why it is going back a stage.", 422)
      const now = new Date().toISOString(); const col = { triage: "triagedAt", contain: "containedAt", recover: "recoveredAt" } as const
      for (let k = a + 1; k <= b; k++) { const c = col[STAGES[k] as keyof typeof col]; if (c && !x[c]) x[c] = now }
      x.status = to
    }
    x.events.push(ev("status", s.constituentId, `${to === "closed" ? "Closed" : `Moved to ${STAGE_LABEL[to]}`}${note?.trim() ? `: ${note.trim()}` : ""}`)); save(); await audit(s.constituentId, "pulse.incident.status_changed", refOf(x.n), `→ ${STAGE_LABEL[to]}`)
  },
  async addIncidentNote(i: string, text: string) { await latency(); const s = requireAal2(); tech(s); const x = find(i); if (text.trim().length < 2) throw new ApiError("Write a note", 400); x.events.push(ev("note", s.constituentId, text.trim())); save() },
  async addIncidentLink(i: string, l: { kind: IncidentLink["kind"]; refId: string; label: string; href?: string | null; alertKind?: string }) {
    await latency(); const s = requireAal2(); manage(s); const x = find(i); notClosed(x)
    if (x.links.some((k) => k.kind === l.kind && k.refId === l.refId)) throw new ApiError("That is already linked to this incident.", 409)
    x.links.push({ id: id(), kind: l.kind, refId: l.refId, label: l.label, href: l.href ?? null, meta: l.alertKind ? { alertKind: l.alertKind } : {}, addedBy: nameOf(s.constituentId), addedAt: new Date().toISOString() })
    x.events.push(ev("link", s.constituentId, `Linked ${l.kind.replace("_", " ")}: ${l.label}`)); save()
  },
  async removeIncidentLink(i: string, linkId: string) { await latency(); const s = requireAal2(); manage(s); const x = find(i); notClosed(x); x.links = x.links.filter((l) => l.id !== linkId); save() },
  async addIncidentTask(i: string, t: { title: string; detail?: string; ownerId?: string | null; dueAt?: string | null }) {
    await latency(); const s = requireAal2(); manage(s); const x = find(i); notClosed(x)
    if (t.title.trim().length < 3) throw new ApiError("Say what needs doing", 400)
    x.taskList.push(task(t.title.trim(), { detail: t.detail ?? "", ownerId: t.ownerId ?? null, owner: t.ownerId ? nameOf(t.ownerId) : null, dueAt: t.dueAt ?? null })); x.events.push(ev("task", s.constituentId, `Task added: ${t.title.trim()}`)); save()
  },
  async updateIncidentTask(i: string, taskId: string, p: { done?: boolean; ownerId?: string | null }) {
    await latency(); const s = requireAal2(); const x = find(i); const t = x.taskList.find((k) => k.id === taskId); if (!t) throw new ApiError("Task not found", 404)
    const own = t.ownerId === s.constituentId && p.done !== undefined && Object.keys(p).length === 1
    if (!own) manage(s); notClosed(x)
    if (p.ownerId !== undefined) { t.ownerId = p.ownerId; t.owner = p.ownerId ? nameOf(p.ownerId) : null }
    if (p.done !== undefined) { t.done = p.done; t.doneAt = p.done ? new Date().toISOString() : null; t.doneBy = p.done ? nameOf(s.constituentId) : null; x.events.push(ev("task", s.constituentId, `${p.done ? "Done" : "Reopened"}: ${t.title}`)); await audit(s.constituentId, p.done ? "pulse.incident.task_done" : "pulse.incident.task_reopened", refOf(x.n), t.title) }
    save()
  },
  async attachPlaybook(i: string, key: string) { await latency(); const s = requireAal2(); manage(s); const x = find(i); notClosed(x); attach(x, key, s); save() },
  async postIncidentUpdate(i: string, u: { state: "investigating" | "identified" | "monitoring" | "resolved"; body: string; post: boolean; title?: string }) {
    await latency(); const s = requireAal2(); manage(s); const x = find(i); notClosed(x)
    if (u.body.trim().length < 10) throw new ApiError("Write a short update people can understand", 400)
    if (TECHNICAL.test(u.body)) throw new ApiError("Keep technical details (addresses, errors, versions, keys) off the status page.", 422)
    const posted = u.post && !x.drill
    x.events.push(ev("comms", s.constituentId, `${posted ? "Posted to the status page" : u.post ? "Practice only, not posted" : "Update for staff"} (${u.state}): ${u.body.trim()}`)); save()
    return { posted, id: posted ? id() : null, href: posted ? "/status" : null, reason: u.post && x.drill ? "This is a game day, so nothing was posted to the status page." : null }
  },
  async saveIncidentReview(i: string, r: ReviewInput) {
    await latency(); const s = requireAal2(); manage(s); const x = find(i); notClosed(x)
    if (STAGES.indexOf(x.status) < 3) throw new ApiError("The review starts once the incident is recovered.", 409)
    if (x.review?.publishedAt) throw new ApiError("The review is published and can't be changed.", 409)
    x.review = { ...r, followUps: r.followUps.map((f) => ({ title: f.title, kind: f.kind, ownerId: f.ownerId ?? null, createdRef: null })), aiDrafted: r.aiDrafted ?? false, updatedBy: nameOf(s.constituentId), updatedAt: new Date().toISOString(), publishedBy: null, publishedAt: null }; save()
  },
  async draftIncidentReview(i: string): Promise<ReviewInput> {
    await latency(); const s = requireAal2(); manage(s); const x = find(i)
    const done = x.taskList.filter((t) => t.done).length
    return { whatHappened: `${x.title}. It was opened as ${x.severity.toUpperCase()} and moved through ${x.events.filter((e) => e.kind === "status").length} stage changes. ${x.events.filter((e) => e.kind === "note").map((e) => e.text).join(" ")}`.trim(), impact: x.services.length ? `Affected: ${x.services.join(", ")}. The exact impact isn't recorded: please add it.` : "The impact isn't recorded: please add it.", wentWell: `${done} of ${x.taskList.length} tasks were completed and every step is on the timeline.`, toChange: "Not recorded yet: add what you would change.", followUps: [], aiDrafted: true }
  },
  async publishIncidentReview(i: string) {
    await latency(); const s = requireAal2(); manage(s); const x = find(i); const r = x.review
    if (!r) throw new ApiError("Write the review first.", 409)
    if (x.commanderId !== s.constituentId && !has(s, "pulse.lead")) throw new ApiError("The commander or the lead publishes the review.", 403)
    if (r.whatHappened.trim().length < 20 || r.impact.trim().length < 5 || r.wentWell.trim().length < 5 || r.toChange.trim().length < 5) throw new ApiError("Fill in every part of the review before publishing.", 422)
    r.followUps = r.followUps.map((f): FollowUp => { x.taskList.push(task(f.title, { source: "review", ownerId: f.ownerId, owner: f.ownerId ? nameOf(f.ownerId) : null })); return { ...f, createdRef: "task" } })
    r.publishedAt = new Date().toISOString(); r.publishedBy = nameOf(s.constituentId); if (x.status === "recover") x.status = "review"
    x.events.push(ev("review", s.constituentId, `Review published with ${r.followUps.length} follow-ups`)); save(); await audit(s.constituentId, "pulse.incident.review_published", refOf(x.n), x.title)
  },
  async exportIncident(i: string): Promise<{ filename: string; markdown: string }> {
    await latency(); tech(requireAal2()); const x = detail(find(i))
    const md = [`# ${x.ref}: ${x.title}${x.drill ? " (game day)" : ""}`, "", `- Severity: ${x.severity.toUpperCase()}`, `- Status: ${STAGE_LABEL[x.status]}`, `- Commander: ${x.commander ?? "none"}`, `- Opened: ${x.openedAt}`, "", "## Timeline", "", ...x.events.map((e) => `- ${e.at.slice(0, 16)} (${nameOf(e.by)}) ${e.text}`), "", "## Tasks", "", ...x.taskList.map((t) => `- [${t.done ? "x" : " "}] ${t.title}`), ""].join("\n")
    return { filename: `${x.ref}.md`, markdown: md }
  },
  async startGameDay(playbook: string): Promise<{ id: string }> {
    await latency(); const s = requireAal2(); manage(s); const pb = load().playbooks.find((p) => p.key === playbook); if (!pb) throw new ApiError("Playbook not found", 404)
    const d = load(); const x: Inc = { n: d.seq++, id: id(), title: `Game day: ${pb.title}`, summary: `A practice run of the "${pb.title}" playbook. Nothing here is real: no alerts were raised, nothing will be posted to the status page, and it is left out of the monthly numbers.`, severity: "sev3", status: "detect", category: "other", drill: true, commanderId: s.constituentId, commander: nameOf(s.constituentId), openedBy: nameOf(s.constituentId), services: [], personalData: false, openedAt: new Date().toISOString(), startedAt: null, triagedAt: null, containedAt: null, recoveredAt: null, closedAt: null, links: [], events: [ev("opened", s.constituentId, `Game day started: ${pb.title}`)], taskList: [], playbooks: [], review: null, reviewRequired: false, statusPageConnected: true, findingsConnected: true }
    d.incidents.unshift(x); attach(x, playbook, s); save(); return { id: x.id }
  },
  async playbooks(): Promise<Playbook[]> { await latency(); tech(requireAal2()); return clone(load().playbooks) },
  async savePlaybook(key: string, p: { title: string; description: string; alertKinds: string[]; steps: Playbook["steps"] }) {
    await latency(); const s = requireAal2(); manage(s)
    if (p.title.trim().length < 4 || !p.steps.length) throw new ApiError("Add a title and at least one step", 400)
    const d = load(); const k = key || p.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); const cur = d.playbooks.find((x) => x.key === k)
    if (cur) Object.assign(cur, p, { version: cur.version + 1, updatedBy: nameOf(s.constituentId), updatedAt: new Date().toISOString() }); else d.playbooks.push({ key: k, ...p, version: 1, updatedBy: nameOf(s.constituentId), updatedAt: new Date().toISOString() })
    save(); await audit(s.constituentId, cur ? "pulse.playbook.updated" : "pulse.playbook.created", p.title, `${p.steps.length} steps`)
  },
  async team(): Promise<TeamMember[]> { await latency(); tech(requireAal2()); return DEMO_USERS.filter((u) => u.roles.some((r) => ["pulse.lead", "pulse.analyst", "pulse.engineer", "pulse.responder"].includes(r))).map((u) => ({ id: u.constituentId, name: u.fullName, roles: u.roles })) },
  async postureFacts(): Promise<PostureData> {
    await latency(); tech(requireAal2()); const d = load(); const inc = d.incidents.filter((x) => !x.drill)
    return { facts: [
      { key: "security_score", label: "Security posture", value: 71, unit: "/100", status: "warn", source: "Exposure scans (demo)", href: "/findings" },
      { key: "sla_compliance", label: "Fixed within the deadline (90 days)", value: 82, unit: "%", status: "warn", source: "Exposure scans (demo)" },
      { key: "open_critical", label: "Open critical findings", value: 1, status: "bad", source: "Exposure scans (demo)", href: "/findings" },
      { key: "uptime_30d", label: "Uptime, last 30 days", value: 99.71, unit: "%", status: "warn", source: "Service checks (demo)", href: "/services" },
      { key: "uptime_target", label: "Uptime target", value: 99.5, unit: "%", status: "unknown", source: "Service checks (demo)" },
      { key: "backup_age_h", label: "Hours since the last database backup", value: 9, unit: "h", status: "good", source: "Service checks (demo)", href: "/jobs" },
      { key: "restore_drill_days", label: "Days since a passed restore test", value: 41, unit: "days", status: "good", source: "Service checks (demo)" },
      { key: "certs_expiring", label: "Certificates and renewals due in 30 days", value: 3, status: "warn", source: "Service checks (demo)", href: "/credits#expiries" },
      { key: "mfa_coverage", label: "Admin accounts with two-step sign-in", value: 75, unit: "%", status: "warn", source: "Access register (demo)", href: "/access" },
      { key: "incidents_open", label: "Incidents open now", value: inc.filter(open).length, status: inc.some(open) ? "warn" : "good", source: "Incidents", href: "/incidents" },
      { key: "mttr_hours", label: "Mean time to recover", value: 6.2, unit: "hours", status: "warn", source: "Incidents" },
      { key: "mttd_hours", label: "Mean time to detect", value: 0.3, unit: "hours", status: "good", source: "Incidents" },
    ], sources: [{ key: "incidents", area: "Incidents", label: "Incidents", connected: true, error: null }, { key: "demo", area: "Demo", label: "Demo data for the other areas", connected: true, error: null }] }
  },
  async disclosures(): Promise<Disclosure[]> { await latency(); const s = requireAal2(); if (!has(s, "pulse.lead", "pulse.analyst", "pulse.responder")) throw new ApiError("Not allowed", 403); return clone(load().disclosures) },
  async handleDisclosure(i: string, action: "triage" | "dismiss" | "finding", note?: string) {
    await latency(); const s = requireAal2(); if (!has(s, "pulse.lead", "pulse.analyst", "pulse.responder")) throw new ApiError("Not allowed", 403)
    const x = load().disclosures.find((d) => d.id === i); if (!x) throw new ApiError("Report not found", 404); if (x.status === "finding" || x.status === "dismissed") throw new ApiError("This report has already been handled.", 409)
    x.status = action === "triage" ? "triaged" : action === "dismiss" ? "dismissed" : "finding"; x.findingRef = action === "finding" ? "PUL-099" : null; x.handledBy = nameOf(s.constituentId); x.handledAt = new Date().toISOString(); x.note = note ?? null
    save(); await audit(s.constituentId, `pulse.disclosure.${x.status}`, x.ref, x.subject); return { status: x.status, findingRef: x.findingRef }
  },
  async integrations(): Promise<Integration[]> {
    await latency(); tech(requireAal2())
    return [{ key: "ai", name: "GTAI (AI gateway)", area: "Respond", connected: true, detail: "Demo: scripted answers.", setup: "Set ANTHROPIC_API_KEY and AI_ENABLED on the backend." }, { key: "status", name: "Public status page", area: "Run", connected: true, detail: "Demo.", setup: "Starts with the run area's workers." }, { key: "sentry", name: "Sentry (errors)", area: "Run", connected: false, detail: "No error tracking.", setup: "Create a free Sentry project and set SENTRY_DSN." }, { key: "security-txt", name: "security.txt and report form", area: "Respond", connected: true, detail: "Served by the API.", setup: "Publish security.txt on the website at /.well-known/security.txt." }]
  },
  async notifyKinds(): Promise<{ kinds: { id: string; label: string; hint: string }[]; prefs: NotifyPrefs }> {
    await latency(); const s = requireAal2()
    return { kinds: [{ id: "incidents", label: "Incidents", hint: "Opened, handed to you, tasks given to you, reviews to write" }, { id: "alerts", label: "Alerts", hint: "Outages, low credits, missed jobs and attacks" }, { id: "findings", label: "Findings", hint: "Weaknesses assigned to you and deadlines" }, { id: "digest", label: "Weekly digest", hint: "One short note each Monday morning" }, { id: "reports", label: "Reports and summaries", hint: "Board summary to publish, weaknesses reported from outside" }], prefs: load().prefs[s.constituentId] ?? {} }
  },
  async setNotifyPrefs(p: NotifyPrefs) { await latency(); const s = requireAal2(); load().prefs[s.constituentId] = p; save() },
  async draftSummary(_month: string, useAi: boolean): Promise<{ aiNote: string | null; text?: string; aiDrafted?: boolean }> { void useAi; await latency(); return { aiNote: "Demo mode: the draft is always the plain one." } },
  async incidentTasksForMe(): Promise<{ id: string; title: string; detail: string; href: string; at: string; kind: "INCIDENT" | "INCIDENT_TASK" }[]> {
    const s = requireAal2(); const out: { id: string; title: string; detail: string; href: string; at: string; kind: "INCIDENT" | "INCIDENT_TASK" }[] = []
    for (const x of load().incidents.filter((v) => open(v) && !v.drill)) {
      if (x.commanderId === s.constituentId) out.push({ id: `inc-${x.id}`, kind: "INCIDENT", title: `${refOf(x.n)}: ${x.title}`, detail: `You're in charge · ${x.severity.toUpperCase()} · ${x.status}`, href: `/incidents/${x.id}`, at: x.openedAt })
      for (const t of x.taskList.filter((k) => !k.done && k.ownerId === s.constituentId)) out.push({ id: `inc-task-${t.id}`, kind: "INCIDENT_TASK", title: t.title, detail: `${refOf(x.n)} · ${x.title}`, href: `/incidents/${x.id}`, at: t.dueAt ?? x.openedAt })
    }
    return out
  },
  /** Demo search over incidents and playbooks (the API searches every area). */
  async searchRespond(q: string) { const s = requireAal2(); if (!has(s, "pulse.lead", "pulse.analyst", "pulse.responder")) return []; const t = q.toLowerCase(); return load().incidents.filter((x) => `${refOf(x.n)} ${x.title}`.toLowerCase().includes(t)).map((x) => ({ id: x.id, kind: "incident", title: `${refOf(x.n)} ${x.title}`, ref: `${x.severity.toUpperCase()} · ${x.status}`, href: `/incidents/${x.id}` })) },
}

function attach(x: Inc, key: string, s: MockSession) {
  const pb = load().playbooks.find((p) => p.key === key); if (!pb) throw new ApiError("Playbook not found", 404)
  if (x.playbooks.includes(key)) throw new ApiError("That playbook is already on this incident.", 409)
  x.playbooks.push(key); x.taskList.push(...pb.steps.map((st, n) => task(st.text, { detail: `Usually done by: ${st.owner}`, source: "playbook", playbook: key, step: n + 1, needsPin: st.needsPin })))
  x.events.push(ev("task", s.constituentId, `Playbook started: ${pb.title} (${pb.steps.length} steps)`))
}
