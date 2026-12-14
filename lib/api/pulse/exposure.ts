/** YPF Pulse API mode: exposure (assets, findings, scans). Same signatures as the demo; the extras below are API-only. */
import { API_URL, del, get, patch, post, put } from "../http"
import type { Pulse } from "../pulse-api"
import { rememberNames } from "./names"
import type { Asset, Finding } from "../../pulse/types"

type Row = Record<string, unknown>
const remember = (rows: Row[], keys: string[]) => {
  const people: Record<string, string> = {}
  for (const r of rows) for (const k of keys) { const id = r[k] as string | undefined; const n = r[`${k}Name`] as string | undefined; if (id && n) people[id] = n }
  rememberNames(people)
}

export const exposureApi: Partial<Pulse> = {
  async assets() {
    const rows = await get<(Asset & { ownerName: string })[]>("/assets")
    remember(rows as unknown as Row[], ["owner"])
    return rows
  },
  async addAsset(input) {
    await post("/assets", input)
  },
  async verifyAsset(id: string, method?: "dns_txt" | "well_known" | "manual", reason?: string) {
    await post(`/assets/${id}/verify`, { method, reason })
  },
  async findings() {
    const rows = await get<(Finding & { asset: string })[]>("/findings")
    remember(rows as unknown as Row[], ["owner"])
    return rows
  },
  async finding(id: string) {
    const f = await get<Finding & { asset: Asset | null; events: (Finding["events"][number] & { byName: string })[]; risk: (NonNullable<Finding["risk"]> & { approvedByName: string }) | null }>(`/findings/${id}`)
    const people: Record<string, string> = {}
    for (const e of f.events) if (e.by !== "system") people[e.by] = e.byName
    if (f.risk) people[f.risk.approvedBy] = f.risk.approvedByName
    if (f.owner) people[f.owner] = (f as unknown as { ownerName: string }).ownerName
    rememberNames(people)
    return f
  },
  async updateFinding(id, patchBody) {
    await patch(`/findings/${id}`, patchBody)
  },
  async verifyScan(id: string) {
    return post<{ closed: boolean; rechecked: boolean; message: string }>(`/findings/${id}/verify`)
  },
  async createIssue(id: string) {
    return (await post<{ number: number }>(`/findings/${id}/issue`)).number
  },
  async acceptRisk(id, input) {
    await post(`/findings/${id}/accept-risk`, input)
  },
  async falsePositive(id: string, reason: string) {
    await post(`/findings/${id}/false-positive`, { reason })
  },
  async addManualFinding(input) {
    return post<string>("/findings/manual", input)
  },
}

/** API-only features (the demo has no equivalent): the screens show them only in API mode. */
export interface ScanSource { id: string; name: string; asset: string; assetId: string; tokenPrefix: string; expiresAt: string; lastUsedAt: string | null; lastStatus: string | null; status: "active" | "expired" | "revoked" }
export interface Proof { methods: string[]; dns: { name: string; alsoAccepted: string; type: string; value: string } | null; wellKnown: { url: string; content: string } | null }
export interface AiExplanation { explanation: string; impactForYpf: string; exploitable: "likely" | "possible" | "unlikely" | "unknown"; exploitableWhy: string; fixSteps: string[]; prDescription: string; label: string; generatedAt: string; cached: boolean }
export interface Posture { score: number; level: string; open: Record<string, number>; openTotal: number; overdue: number; dueWithin3Days: number; slaCompliancePct: number | null; meanDaysToFix90: number | null; coverage: { scanned: number; total: number }; waitingForProof: number; trend: { day: string; score: number }[]; changeSince7Days: number | null; howItIsWorked: string }

export const exposureExtra = {
  owners: () => get<{ id: string; name: string; email: string | null }[]>("/owners"),
  proof: (assetId: string) => get<Proof>(`/assets/${assetId}/proof`),
  scanNow: (assetId: string) => post<{ checked: string[]; couldNotRun: { group: string; error: string }[]; found: number; created: number; closed: number }>(`/assets/${assetId}/scan`),
  sources: () => get<ScanSource[]>("/ingest-sources"),
  createSource: (name: string, assetId: string) => post<{ token: string; asset: string; expiresAt: string }>("/ingest-sources", { name, assetId }),
  revokeSource: (id: string) => del(`/ingest-sources/${id}`),
  explain: (id: string, refresh = false) => post<AiExplanation>(`/findings/${id}/explain`, { refresh }),
  linkIssue: (id: string, url: string) => post<{ number: number }>(`/findings/${id}/issue-link`, { url }),
  posture: () => get<Posture>("/posture"),
  sla: () => get<{ days: Record<string, number> }>("/sla"),
  setSla: (days: Record<string, number>) => put("/sla", days),
  exportUrl: () => `${API_URL}/pulse/findings/export.csv`,
}
