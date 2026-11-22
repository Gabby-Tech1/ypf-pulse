/**
 * What each YPF Pulse role may do (Pulse SRS §1). Used only to decide what to
 * SHOW; the backend checks every action itself. Board viewers see only the
 * monthly summary.
 */
import type { Role } from "./types"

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
  ASSETS: "pulse.assets.manage",
  ALERTS: "pulse.alerts.triage",
  BLOCKS_LIFT: "pulse.blocks.lift",
  ACTIONS_HIGH: "pulse.actions.high",
  POLICY: "pulse.policy.manage",
  ONCALL: "pulse.oncall.manage",
  DEVICES: "pulse.devices.manage",
  ACCESS: "pulse.access.manage",
  SUMMARY_READ: "pulse.summary.read",
  SUMMARY_PUBLISH: "pulse.summary.publish",
  AUDIT: "pulse.audit.read",
} as const
export type Permission = (typeof P)[keyof typeof P]

const TECH: Permission[] = [P.HEALTH_READ, P.FINDINGS_READ, P.SUMMARY_READ]
const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  "pulse.lead": [...TECH, P.HEALTH_MANAGE, P.STATUS_POST, P.JOBS_RETRY, P.FINDINGS_ALL, P.FINDINGS_UPDATE, P.FALSE_POSITIVE, P.RISK_ACCEPT, P.ASSETS, P.ALERTS, P.BLOCKS_LIFT, P.ACTIONS_HIGH, P.POLICY, P.ONCALL, P.DEVICES, P.ACCESS, P.SUMMARY_PUBLISH, P.AUDIT],
  "pulse.analyst": [...TECH, P.HEALTH_MANAGE, P.STATUS_POST, P.JOBS_RETRY, P.FINDINGS_ALL, P.FINDINGS_UPDATE, P.FALSE_POSITIVE, P.ASSETS, P.ALERTS, P.BLOCKS_LIFT, P.DEVICES, P.ACCESS, P.AUDIT],
  "pulse.engineer": [...TECH, P.HEALTH_MANAGE, P.JOBS_RETRY, P.FINDINGS_UPDATE],
  "pulse.responder": [...TECH, P.STATUS_POST, P.JOBS_RETRY, P.FINDINGS_ALL, P.ALERTS, P.BLOCKS_LIFT, P.ACTIONS_HIGH],
  "pulse.board_viewer": [P.SUMMARY_READ],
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
}
