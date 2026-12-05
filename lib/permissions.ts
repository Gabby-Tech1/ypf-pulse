/**
 * What each YPF Pulse role may do (Pulse SRS §1). Used only to decide what to
 * SHOW; the backend checks every action itself. Board viewers see only the
 * monthly summary.
 */
import type { Role } from "./types"

/** Mirrors ypf-backend/modules/pulse/policies.ts (same strings, same roles). */
export const P = {
  HEALTH_READ: "pulse.health.read",
  HEALTH_MANAGE: "pulse.health.manage",
  STATUS_POST: "pulse.status.post",
  JOBS_RETRY: "pulse.jobs.retry",
  FINDINGS_READ: "pulse.findings.read",
  FINDINGS_ALL: "pulse.findings.read_all",
  FINDINGS_UPDATE: "pulse.findings.update",
  FALSE_POSITIVE: "pulse.findings.false_positive",
  RISK_ACCEPT: "pulse.risk.accept",
  SCANS_RUN: "pulse.scans.run",
  ASSETS: "pulse.assets.manage",
  ALERTS_READ: "pulse.alerts.read",
  ALERTS: "pulse.alerts.triage",
  BLOCKS_LIFT: "pulse.blocks.lift",
  ACTIONS_HIGH: "pulse.actions.high",
  RULES_DRAFT: "pulse.rules.draft",
  RULES_MANAGE: "pulse.rules.manage",
  POLICY: "pulse.policy.manage",
  INCIDENTS: "pulse.incidents.manage",
  ONCALL: "pulse.oncall.manage",
  DEVICES: "pulse.devices.manage",
  ACCESS: "pulse.access.manage",
  SUMMARY_READ: "pulse.summary.read",
  SUMMARY_PUBLISH: "pulse.summary.publish",
  AUDIT: "pulse.audit.read",
  ROLES_REQUEST: "pulse.roles.request",
} as const
export type Permission = (typeof P)[keyof typeof P]

const TECH: Permission[] = [P.HEALTH_READ, P.FINDINGS_READ, P.SUMMARY_READ]
const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  "pulse.lead": Object.values(P),
  "pulse.analyst": [...TECH, P.HEALTH_MANAGE, P.STATUS_POST, P.JOBS_RETRY, P.FINDINGS_ALL, P.FINDINGS_UPDATE, P.FALSE_POSITIVE, P.SCANS_RUN, P.ASSETS, P.ALERTS_READ, P.ALERTS, P.BLOCKS_LIFT, P.RULES_DRAFT, P.INCIDENTS, P.DEVICES, P.ACCESS, P.AUDIT],
  "pulse.engineer": [...TECH, P.HEALTH_MANAGE, P.JOBS_RETRY, P.FINDINGS_UPDATE, P.SCANS_RUN],
  "pulse.responder": [...TECH, P.STATUS_POST, P.JOBS_RETRY, P.FINDINGS_ALL, P.ALERTS_READ, P.ALERTS, P.BLOCKS_LIFT, P.ACTIONS_HIGH, P.INCIDENTS],
  "pulse.board_viewer": [P.SUMMARY_READ],
  // Oversight from the UMS. The board sees the monthly summary only. The UMS
  // super admin reads everything, as in Finance, and changes nothing.
  "core.board_member": [P.SUMMARY_READ],
  "core.oversight_admin": [P.HEALTH_READ, P.FINDINGS_READ, P.FINDINGS_ALL, P.ALERTS_READ, P.SUMMARY_READ, P.AUDIT],
}

export function permissionsFor(roles: Role[]): Set<Permission> {
  return new Set(roles.flatMap((r) => ROLE_PERMISSIONS[r] ?? []))
}

export const ROLE_LABELS: Record<Role, string> = {
  "pulse.lead": "Security & ops lead",
  "pulse.analyst": "Security analyst",
  "pulse.engineer": "Software engineer",
  "pulse.responder": "On-call responder",
  "pulse.board_viewer": "Board (summary only)",
  "core.board_member": "Management Board",
  "core.oversight_admin": "UMS Super Admin",
}

/** Technical-team roles: everyone else (board, UMS oversight) sees only the monthly summary. */
export const isTechnical = (roles: readonly Role[]) => roles.some((r) => r.startsWith("pulse.") && r !== "pulse.board_viewer")
