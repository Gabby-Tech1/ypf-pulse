"use client"

/** Findings: one list of weaknesses from every tool, each with an owner, a deadline and a fix. Engineers see their own. */
import { Suspense, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Download, FileWarning, Plus, Search } from "lucide-react"
import { toast } from "sonner"
import { EmptyState, ErrorState, LoadingRows, PageHeader, ToneBadge } from "@/components/common"
import { Field } from "@/components/kit/detail"
import { daysUntil, FSTATUS, SEV } from "@/components/pulse/bits"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { pulse } from "@/lib/data"
import { errorMessage } from "@/lib/api-error"
import { firstName } from "@/lib/mock/seed"
import { IS_API, OwnerSelect, PostureStrip } from "@/components/pulse/exposure-extras"
import { exposureExtra } from "@/lib/api/pulse/exposure"
import { P } from "@/lib/permissions"
import type { Finding, Severity } from "@/lib/pulse/types"
import { useSession } from "@/lib/session"
import { cn } from "@/lib/utils"
import { PersonName } from "@/components/person-avatar"

const KIND: Record<Finding["kind"], string> = { dependency: "Dependency", code: "Code", secret: "Secret", config: "Configuration", surface: "Website/server", email: "Email domain", manual: "Pen test / manual" }
const OPEN = ["open", "in_progress", "fixed_pending_verify"]

async function exportCsv() {
  try {
    const res = await fetch(exposureExtra.exportUrl(), { credentials: "include" })
    if (!res.ok) throw new Error((await res.json().catch(() => null))?.message ?? "Export failed")
    const a = document.createElement("a")
    a.href = URL.createObjectURL(await res.blob())
    a.download = `ypf-pulse-findings-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  } catch (e) { toast.error(errorMessage(e)) }
}

export default function Page() { return <Suspense><Findings /></Suspense> }

function Findings() {
  const sp = useSearchParams()
  const { me, can } = useSession()
  const q = useQuery({ queryKey: ["findings"], queryFn: () => pulse.findings() })
  const [view, setView] = useState<"open" | "mine" | "closed">("open")
  const [sev, setSev] = useState<Severity | "all">("all")
  const [find, setFind] = useState("")
  const [adding, setAdding] = useState(false)
  useEffect(() => { if (sp.get("new")) setAdding(true) }, [sp])
  useEffect(() => { if (!can(P.FINDINGS_ALL)) setView("mine") }, [can])
  const list = useMemo(() => (q.data ?? []).filter((f) => (view === "closed" ? !OPEN.includes(f.status) : OPEN.includes(f.status)) && (view !== "mine" || f.owner === me?.constituentId) && (sev === "all" || f.severity === sev) && (!find || `${f.ref} ${f.title} ${f.location} ${f.cve.join(" ")} ${f.asset}`.toLowerCase().includes(find.toLowerCase()))).sort((a, b) => ({ critical: 0, high: 1, medium: 2, low: 3 })[a.severity] - ({ critical: 0, high: 1, medium: 2, low: 3 })[b.severity] || a.dueAt.localeCompare(b.dueAt)), [q.data, view, sev, find, me])
  if (q.error) return <ErrorState error={q.error} />
  if (!q.data) return <LoadingRows rows={8} />
  const open = q.data.filter((f) => OPEN.includes(f.status))
  const overdue = open.filter((f) => Date.parse(f.dueAt) < Date.now())
  const closed = q.data.filter((f) => f.status === "closed")
  return (
    <>
      <PageHeader title="Findings" description="Weaknesses found by the scanners, pen tests and audits. Merged into one per real problem; it only counts as fixed after a re-scan proves it." actions={<>{IS_API && <Button variant="outline" onClick={() => void exportCsv()}><Download /> Export CSV</Button>}{can(P.ASSETS) && <Button onClick={() => setAdding(true)}><Plus /> Add a finding</Button>}</>} />
      {IS_API && <PostureStrip />}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {(["critical", "high", "medium", "low"] as const).map((s) => <button key={s} onClick={() => setSev(sev === s ? "all" : s)} className={cn("surface p-4 text-left", sev === s && "ring-2 ring-primary")}><p className="text-xs text-muted-foreground">{SEV[s].label}</p><p className={cn("text-2xl font-semibold tabular-nums", s === "critical" && open.some((f) => f.severity === s) && "text-red-600")}>{open.filter((f) => f.severity === s).length}</p></button>)}
        <div className="surface p-4"><p className="text-xs text-muted-foreground">Overdue</p><p className={cn("text-2xl font-semibold tabular-nums", overdue.length && "text-amber-600")}>{overdue.length}</p><p className="text-[11px] text-muted-foreground">{closed.length} closed so far</p></div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg border p-0.5" role="tablist">{(["open", "mine", "closed"] as const).filter((v) => v !== "open" || can(P.FINDINGS_ALL)).map((v) => <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)} className={cn("rounded-md px-3 py-1 text-sm", view === v ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>{v === "open" ? "All open" : v === "mine" ? "Mine" : "Closed"}</button>)}</div>
        <div className="relative ml-auto"><Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" /><Input className="w-64 pl-8" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search title, CVE, repo…" aria-label="Search findings" /></div>
      </div>
      {list.length === 0 ? <EmptyState title={(q.data ?? []).length === 0 ? "No findings yet" : "Nothing here"} description={view === "mine" ? "No open findings are yours. Nice." : (q.data ?? []).length === 0 ? "Findings arrive from scans and pen tests, or add one by hand. Nothing has been reported." : "Try another filter."} icon={FileWarning} /> : (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card">{list.map((f) => { const n = daysUntil(f.dueAt); const late = OPEN.includes(f.status) && n < 0; return (
          <li key={f.id}><Link href={`/findings/${f.id}`} className="flex flex-wrap items-center gap-3 px-5 py-3 hover:bg-muted/40">
            <span className="w-16 font-mono text-xs text-muted-foreground">{f.ref}</span>
            <ToneBadge tone={SEV[f.severity].tone}>{SEV[f.severity].label}</ToneBadge>
            <span className="min-w-0 flex-1"><span className="block truncate font-medium">{f.title}</span><span className="text-xs text-muted-foreground">{KIND[f.kind]} · {f.asset} · {f.sources.join(", ")}</span></span>
            <span className="w-28 text-xs text-muted-foreground"><PersonName id={f.owner} name={firstName(f.owner)} /></span>
            <span className={cn("w-24 text-right text-xs", late ? "font-medium text-red-600" : "text-muted-foreground")}>{OPEN.includes(f.status) ? (late ? `${-n} days late` : n === 0 ? "due today" : `due in ${n} days`) : ""}</span>
            <ToneBadge tone={FSTATUS[f.status].tone} dot={false}>{FSTATUS[f.status].label}</ToneBadge>
          </Link></li>
        ) })}</ul>
      )}
      {adding && <AddFinding onClose={() => setAdding(false)} />}
    </>
  )
}

function AddFinding({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient()
  const assets = useQuery({ queryKey: ["assets"], queryFn: () => pulse.assets() })
  const [f, setF] = useState({ title: "", severity: "high" as Severity, assetId: IS_API ? "" : "a-api", location: "", impact: "", fix: "", owner: IS_API ? "" : "u-kojoa", source: "Pen test 2026" })
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p })
  const go = useMutation({ mutationFn: () => pulse.addManualFinding(f), onSuccess: () => { toast.success("Finding added and the owner told"); void qc.invalidateQueries({ queryKey: ["findings"] }); onClose() }, onError: (e) => toast.error(errorMessage(e)) })
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader><DialogTitle>Add a finding</DialogTitle><DialogDescription>From a pen test, an audit, a responsible-disclosure report or something you spotted. The deadline comes from its severity.</DialogDescription></DialogHeader>
        <div className="space-y-3">
          <Field label="Title" htmlFor="af-t"><Input id="af-t" value={f.title} onChange={(e) => set({ title: e.target.value })} placeholder="e.g. Session cookie missing the Secure flag on UMS" /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Severity" htmlFor="af-s"><Select value={f.severity} onValueChange={(v) => set({ severity: v as Severity })}><SelectTrigger id="af-s" className="w-full"><SelectValue /></SelectTrigger><SelectContent>{(["critical", "high", "medium", "low"] as const).map((s) => <SelectItem key={s} value={s}>{SEV[s].label}</SelectItem>)}</SelectContent></Select></Field>
            <Field label="Source" htmlFor="af-src"><Input id="af-src" value={f.source} onChange={(e) => set({ source: e.target.value })} /></Field>
            <Field label="Asset" htmlFor="af-a"><Select value={f.assetId || undefined} onValueChange={(v) => set({ assetId: v })}><SelectTrigger id="af-a" className="w-full"><SelectValue /></SelectTrigger><SelectContent>{assets.data?.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}</SelectContent></Select></Field>
            <Field label="Owner" htmlFor="af-o"><OwnerSelect id="af-o" value={f.owner} onChange={(v) => set({ owner: v })} /></Field>
          </div>
          <Field label="Where" htmlFor="af-l"><Input id="af-l" value={f.location} onChange={(e) => set({ location: e.target.value })} placeholder="URL, file:line or host" /></Field>
          <Field label="What it means for YPF" htmlFor="af-i"><Textarea id="af-i" rows={2} value={f.impact} onChange={(e) => set({ impact: e.target.value })} /></Field>
          <Field label="How to fix it" htmlFor="af-f"><Textarea id="af-f" rows={2} value={f.fix} onChange={(e) => set({ fix: e.target.value })} /></Field>
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={go.isPending} onClick={() => go.mutate()}>Add finding</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
