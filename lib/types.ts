/**
 * Shared shapes for YPF Pulse. Platform shapes (session, roles, notifications)
 * match the other YPF apps because they come from the same backend core.
 * Pulse-specific shapes are in `lib/pulse/types.ts`.
 */
export type Money = string

export type Role =
  | "pulse.lead"
  | "pulse.analyst"
  | "pulse.engineer"
  | "pulse.responder"
  | "pulse.board_viewer"
  | "core.board_member"
  | "core.oversight_admin"

export interface Me {
  constituentId: string
  fullName: string
  email: string
  title: string
  /** Profile photo from the YPF account (API mode). */
  photoUrl?: string | null
  roles: Role[]
  /** The YPF apps this person can open (from /core/me). Absent in demo mode. */
  apps?: string[]
}

export interface SessionState {
  aal: 1 | 2
  mfaVerifiedAt: string | null
}

export interface AppNotification {
  id: string
  to: string
  at: string
  title: string
  body: string | null
  href: string | null
  read: boolean
  tone?: "good" | "warn" | "bad" | "info"
}

export interface AuditEvent {
  id: string
  at: string
  actor: string
  action: string
  target: string
  detail: string | null
  reason: string | null
  hash: string
}
