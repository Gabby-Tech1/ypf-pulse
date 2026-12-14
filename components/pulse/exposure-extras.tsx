"use client"

/** Exposure features that exist only against the real backend: owners, scan connections, deadlines, posture, AI help, issue links. */
import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Copy, KeyRound, Plug, Sparkles, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { ToneBadge } from "@/components/common"
import { Section, rel } from "@/components/pulse/bits"
import { useStepUp } from "@/components/step-up"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { exposureExtra, type AiExplanation } from "@/lib/api/pulse/exposure"
import { errorMessage, isStepUpError } from "@/lib/api-error"
import { DATA_SOURCE } from "@/lib/data"
import { DEMO_USERS } from "@/lib/mock/seed"
import { isTechnical } from "@/lib/permissions"
import { cn } from "@/lib/utils"

export const IS_API = DATA_SOURCE === "api"
const fail = (e: unknown) => { if (!isStepUpError(e)) toast.error(errorMessage(e)) }

/** People who can own an asset or a finding. */
export function useOwners(): { id: string; name: string }[] {
  const q = useQuery({ queryKey: ["owners"], queryFn: () => exposureExtra.owners(), enabled: IS_API, staleTime: 60_000 })
  if (!IS_API) return DEMO_USERS.filter((u) => isTechnical(u.roles)).map((u) => ({ id: u.constituentId, name: u.fullName }))
  return q.data ?? []
}

export function OwnerSelect({ id, value, onChange, small }: { id?: string; value: string; onChange: (v: string) => void; small?: boolean }) {
  const owners = useOwners()
  return (
    <Select value={value || undefined} onValueChange={onChange}>
      <SelectTrigger id={id} size={small ? "sm" : undefined} className={small ? "h-8 w-44" : "w-full"}><SelectValue placeholder="Choose a person" /></SelectTrigger>
      <SelectContent>{owners.map((o) => <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>)}</SelectContent>
    </Select>
  )
}

/** The CI connections (one token per pipeline) and the fix deadlines. */
export function ScanConnections({ assets, can }: { assets: { id: string; name: string; type: string; verifiedAt: string | null }[]; can: boolean }) {
  const qc = useQueryClient()
  const withStepUp = useStepUp()
  const q = useQuery({ queryKey: ["scan-sources"], queryFn: () => exposureExtra.sources() })
  const sla = useQuery({ queryKey: ["sla"], queryFn: () => exposureExtra.sla() })
  const [name, setName] = useState("")
  const [assetId, setAssetId] = useState("")
  const [token, setToken] = useState<string | null>(null)
  const [days, setDays] = useState<Record<string, string>>({})
  const eligible = assets.filter((a) => a.verifiedAt && a.type !== "third_party" && a.type !== "device")
  const make = useMutation({ mutationFn: () => withStepUp(() => exposureExtra.createSource(name, assetId), "Create a scan token"), onSuccess: (r) => { setToken(r.token); setName(""); void qc.invalidateQueries({ queryKey: ["scan-sources"] }) }, onError: fail })
  const revoke = useMutation({ mutationFn: (id: string) => withStepUp(() => exposureExtra.revokeSource(id), "Revoke a scan token"), onSuccess: () => { toast.success("Revoked"); void qc.invalidateQueries({ queryKey: ["scan-sources"] }) }, onError: fail })
  const save = useMutation({ mutationFn: () => withStepUp(() => exposureExtra.setSla(Object.fromEntries(Object.entries({ ...sla.data!.days, ...Object.fromEntries(Object.entries(days).map(([k, v]) => [k, Number(v)])) }))), "Change the fix deadlines"), onSuccess: () => { toast.success("Deadlines saved"); setDays({}); void qc.invalidateQueries({ queryKey: ["sla"] }) }, onError: fail })
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Section title="Scan connections" description="Lets a GitHub pipeline send its scan results to Pulse. Each token works for one asset only and ends after 90 days.">
        <div className="space-y-3 p-5">
          {token && <div className="space-y-2 rounded-xl border border-amber-500/40 bg-amber-500/5 p-3 text-sm"><p className="font-medium">Copy this token now. It is shown only once.</p><div className="flex items-center gap-2"><code className="min-w-0 flex-1 break-all rounded bg-muted p-2 text-xs">{token}</code><Button size="icon" variant="outline" aria-label="Copy token" onClick={() => { void navigator.clipboard.writeText(token); toast.success("Copied") }}><Copy /></Button></div><p className="text-xs text-muted-foreground">Add it to the repository as the secret <span className="font-mono">PULSE_INGEST_TOKEN</span>.</p><Button size="sm" variant="ghost" onClick={() => setToken(null)}>Done</Button></div>}
          {q.data?.length === 0 && <p className="text-sm text-muted-foreground">No pipeline is connected yet.</p>}
          <ul className="divide-y text-sm">{q.data?.map((s) => (
            <li key={s.id} className="flex items-center gap-3 py-2"><Plug className="size-4 text-muted-foreground" /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{s.name} <span className="font-normal text-muted-foreground">· {s.asset}</span></span><span className="text-xs text-muted-foreground">{s.tokenPrefix}… · {s.lastUsedAt ? `last report ${rel(s.lastUsedAt)} (${s.lastStatus})` : "never used"} · ends {new Date(s.expiresAt).toLocaleDateString("en-GB")}</span></span><ToneBadge tone={s.status === "active" ? "good" : "muted"} dot={false}>{s.status}</ToneBadge>{can && s.status === "active" && <Button size="icon" variant="ghost" aria-label={`Revoke ${s.name}`} onClick={() => revoke.mutate(s.id)}><Trash2 /></Button>}</li>
          ))}</ul>
          {can && (
            <div className="flex flex-wrap items-end gap-2 border-t pt-3">
              <Input className="w-44" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Backend CI" aria-label="Connection name" />
              <Select value={assetId || undefined} onValueChange={setAssetId}><SelectTrigger className="w-48" aria-label="Asset"><SelectValue placeholder="Which asset" /></SelectTrigger><SelectContent>{eligible.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}</SelectContent></Select>
              <Button disabled={make.isPending || name.trim().length < 3 || !assetId} onClick={() => make.mutate()}><KeyRound /> Create token</Button>
            </div>
          )}
        </div>
      </Section>
      <Section title="Fix deadlines" description="Days allowed to fix a finding, by severity. Overdue ones go to the lead.">
        <div className="space-y-3 p-5">
          <div className="grid grid-cols-4 gap-2">{(["critical", "high", "medium", "low"] as const).map((s) => <label key={s} className="text-xs capitalize text-muted-foreground">{s}<Input inputMode="numeric" disabled={!can} value={days[s] ?? String(sla.data?.days[s] ?? "")} onChange={(e) => setDays({ ...days, [s]: e.target.value.replace(/\D/g, "") })} aria-label={`${s} days`} /></label>)}</div>
          {can && <Button size="sm" disabled={save.isPending || !Object.keys(days).length} onClick={() => save.mutate()}><KeyRound /> Save with PIN</Button>}
        </div>
      </Section>
    </div>
  )
}

/** Security posture score and what it is made of. */
export function PostureStrip() {
  const q = useQuery({ queryKey: ["posture"], queryFn: () => exposureExtra.posture(), enabled: IS_API })
  if (!q.data) return null
  const p = q.data
  const tone = p.score >= 85 ? "text-emerald-600" : p.score >= 70 ? "" : p.score >= 50 ? "text-amber-600" : "text-red-600"
  return (
    <div className="surface flex flex-wrap items-center gap-x-8 gap-y-2 p-4" title={p.howItIsWorked}>
      <div><p className="text-xs text-muted-foreground">Security posture</p><p className={cn("text-3xl font-semibold tabular-nums", p.coverage.total === 0 ? "text-muted-foreground" : tone)}>{p.coverage.total === 0 ? "—" : p.score}{p.coverage.total !== 0 && <span className="text-sm text-muted-foreground">/100</span>}</p></div>
      <div className="text-sm"><p>{p.coverage.total === 0 ? "Not measured yet: add an asset and run a scan" : `${p.openTotal} open · ${p.overdue} overdue · ${p.dueWithin3Days} due within 3 days`}</p><p className="text-xs text-muted-foreground">{p.changeSince7Days === null ? "Trend builds up day by day" : `${p.changeSince7Days >= 0 ? "+" : ""}${p.changeSince7Days} since last week`} · scanned {p.coverage.scanned} of {p.coverage.total} assets this week{p.slaCompliancePct !== null && ` · ${p.slaCompliancePct}% fixed on time`}</p></div>
    </div>
  )
}

/** AI explanation (advisory), always labelled. */
export function AiHelp({ id }: { id: string }) {
  const [r, setR] = useState<AiExplanation | null>(null)
  const go = useMutation({ mutationFn: (refresh: boolean) => exposureExtra.explain(id, refresh), onSuccess: setR, onError: (e) => toast.error(errorMessage(e)) })
  return (
    <Section title="AI help" description="Advisory only. A person decides what to do.">
      <div className="space-y-3 p-5 text-sm">
        {!r && <Button variant="outline" disabled={go.isPending} onClick={() => go.mutate(false)}><Sparkles /> {go.isPending ? "Thinking…" : "Explain this for YPF"}</Button>}
        {r && (<>
          <p className="rounded bg-primary/10 px-2 py-1 text-xs font-medium text-primary">{r.label}</p>
          <p>{r.explanation}</p><p><span className="font-medium">For YPF: </span>{r.impactForYpf}</p>
          <p><span className="font-medium">Can it be exploited here? </span><span className="capitalize">{r.exploitable}</span>. {r.exploitableWhy}</p>
          <ol className="list-decimal space-y-1 pl-5">{r.fixSteps.map((s, i) => <li key={i}>{s}</li>)}</ol>
          <p className="text-xs text-muted-foreground">Suggested pull request text: {r.prDescription}</p>
          <Button size="sm" variant="ghost" disabled={go.isPending} onClick={() => go.mutate(true)}>Ask again</Button>
        </>)}
      </div>
    </Section>
  )
}
