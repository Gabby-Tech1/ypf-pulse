/** Shapes for the respond area: incidents, playbooks, posture, outside reports, integrations. Same as the backend's. */

export type IncidentSeverity = "sev1" | "sev2" | "sev3"
export type IncidentStage = "detect" | "triage" | "contain" | "recover" | "review" | "closed"
export type IncidentCategory = "security" | "outage" | "data" | "other"
export const STAGES: IncidentStage[] = ["detect", "triage", "contain", "recover", "review", "closed"]
export const STAGE_LABEL: Record<IncidentStage, string> = { detect: "Detected", triage: "Triage", contain: "Contain", recover: "Recover", review: "Review", closed: "Closed" }
export const SEV_LABEL: Record<IncidentSeverity, string> = { sev1: "Sev 1", sev2: "Sev 2", sev3: "Sev 3" }

export interface IncidentItem {
  id: string; ref: string; title: string; summary: string; severity: IncidentSeverity; status: IncidentStage; category: IncidentCategory; drill: boolean
  commanderId: string | null; commander: string | null; openedBy: string | null; services: string[]; personalData: boolean
  openedAt: string; startedAt: string | null; triagedAt: string | null; containedAt: string | null; recoveredAt: string | null; closedAt: string | null
  tasks: { open: number; done: number }
}
export interface IncidentLink { id: string; kind: "alert" | "finding" | "deploy" | "service" | "status_post" | "asset" | "other"; refId: string; label: string; href: string | null; meta: Record<string, string>; addedBy: string | null; addedAt: string }
export interface IncidentEvent { id: string; at: string; kind: "opened" | "status" | "note" | "action" | "link" | "task" | "comms" | "review" | "system"; by: string; text: string; data: Record<string, unknown> }
export interface IncidentTask { id: string; title: string; detail: string; ownerId: string | null; owner: string | null; dueAt: string | null; source: "manual" | "playbook" | "review"; playbook: string | null; step: number | null; needsPin: boolean; done: boolean; doneAt: string | null; doneBy: string | null }
export interface FollowUp { title: string; kind: "task" | "finding"; ownerId: string | null; createdRef: string | null }
export interface IncidentReview { whatHappened: string; impact: string; wentWell: string; toChange: string; followUps: FollowUp[]; aiDrafted: boolean; updatedBy: string | null; updatedAt: string; publishedBy: string | null; publishedAt: string | null }
export interface IncidentDetail extends IncidentItem {
  links: IncidentLink[]; events: IncidentEvent[]; taskList: IncidentTask[]; playbooks: string[]; review: IncidentReview | null
  reviewRequired: boolean; statusPageConnected: boolean; findingsConnected: boolean
}
export interface OpenIncidentInput {
  title: string; summary?: string; severity: IncidentSeverity; category?: IncidentCategory; commanderId?: string | null; services?: string[]
  personalData?: boolean; startedAt?: string | null; playbook?: string | null
  links?: { kind: IncidentLink["kind"]; refId: string; label: string; href?: string | null; alertKind?: string }[]
}
export interface ReviewInput { whatHappened: string; impact: string; wentWell: string; toChange: string; followUps: { title: string; kind: "task" | "finding"; ownerId?: string | null }[]; aiDrafted?: boolean }

export interface PlaybookStep { text: string; owner: "lead" | "responder" | "analyst" | "engineer" | "anyone"; needsPin: boolean }
export interface Playbook { key: string; title: string; description: string; alertKinds: string[]; steps: PlaybookStep[]; version: number; updatedBy: string | null; updatedAt: string }

export interface PostureFact { key: string; label: string; value: number | string | null; unit?: string; status: "good" | "warn" | "bad" | "unknown"; detail?: string; href?: string; source?: string }
export interface PostureData { facts: PostureFact[]; sources: { key: string; area: string; label: string; connected: boolean; error: string | null }[] }

export interface Disclosure { id: string; ref: string; receivedAt: string; subject: string; description: string; affected: string; contact: string | null; status: "new" | "triaged" | "finding" | "dismissed"; findingRef: string | null; handledBy: string | null; handledAt: string | null; note: string | null }
export interface Integration { key: string; name: string; area: string; connected: boolean; detail: string; setup: string }
export interface TeamMember { id: string; name: string; roles: string[] }
export interface NotifyKind { id: string; label: string; hint: string }
export type NotifyPrefs = Record<string, { inApp: boolean }>
export interface SearchHit { id: string; kind: string; title: string; ref: string | null; href: string }
