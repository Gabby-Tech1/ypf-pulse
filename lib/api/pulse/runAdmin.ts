/**
 * YPF Pulse API mode only: the run-area screens that have no demo equivalent. Registering and changing services and their
 * checks, check-in jobs and their secrets, the backup alert time, and CI deploy hooks. The demo has nothing to show here,
 * so in demo mode `runAdmin` is null and the buttons are not drawn.
 */
import { del, get, patch, post, put } from "../http"

export type CheckKind = "http" | "deep" | "tls" | "db" | "redis" | "queue"
export interface CheckForm { kind: CheckKind; target: string; expectStatus: number | null; expectText: string | null; useHealthToken: boolean; primary: boolean }
export interface ServiceForm {
  key?: string
  name: string
  app: "UMS" | "Website" | "Finance" | "People" | "Studio" | "Pulse" | "Platform"
  kind: "web" | "api" | "database" | "cache" | "worker" | "status"
  url: string | null
  /** Lead or analyst only: an internal address (a server inside YPF's network). */
  internal: boolean
  owner: string | null
  criticality: "crown" | "high" | "medium"
  p95TargetMs: number
  uptimeTarget: number
  showPublic: boolean
  enabled: boolean
  checks: CheckForm[]
}
export interface DeployHook { app: string; env: string; createdAt: string; rotatedAt: string | null; lastUsedAt: string | null }
export interface BackupRhythm { cron: string | null; schedule: string; everyMin: number; maxAgeMin: number; derivedMaxAgeMin: number; overridden: boolean; slow: boolean; recommendation?: { title: string; body: string } | null }

export const runAdminApi = {
  registerService: (f: ServiceForm) => post<{ id: string; key: string }>("/services", f),
  updateService: (id: string, f: Partial<ServiceForm>) => patch<{ id: string }>(`/services/${id}`, f),
  removeService: (id: string) => del<null>(`/services/${id}`),
  createCheckin: (input: { name: string; schedule: string; everyMin: number; graceMin: number }) => post<{ key: string; secret: string; url: string }>("/jobs/heartbeats", { ...input, kind: "job" }),
  rotateCheckin: (key: string) => post<{ key: string; secret: string }>(`/jobs/heartbeats/${encodeURIComponent(key)}/rotate`),
  deployHooks: () => get<DeployHook[]>("/deploy-hooks"),
  createDeployHook: (app: string, env: string) => post<{ app: string; env: string; secret: string; rotated: boolean }>("/deploy-hooks", { app, env }),
  setBackupThreshold: (maxAgeHours: number | null) => put<BackupRhythm>("/jobs/backup-threshold", { maxAgeHours }),
}
export type RunAdmin = typeof runAdminApi
