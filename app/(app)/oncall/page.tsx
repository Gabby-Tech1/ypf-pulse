"use client"

/** On-call rota and runbooks: who gets called, and what to do when something breaks. */
import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { BookOpen, PenLine, PhoneCall, Plus } from "lucide-react"
import { toast } from "sonner"
import { ErrorState, LoadingRows, PageHeader, ToneBadge } from "@/components/common"
import { Field } from "@/components/kit/detail"
import { rel, Section } from "@/components/pulse/bits"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { pulse } from "@/lib/data"
import { errorMessage } from "@/lib/api-error"
import { firstName, nameOf } from "@/lib/mock/seed"
import { P } from "@/lib/permissions"
import type { Runbook } from "@/lib/pulse/types"
import { useSession } from "@/lib/session"
import { cn } from "@/lib/utils"
import { PersonName } from "@/components/person-avatar"


export default function OnCallPage() {
  const qc = useQueryClient()
  const { can } = useSession()
  const q = useQuery({ queryKey: ["oncall"], queryFn: () => pulse.oncall() })
  const team = useQuery({ queryKey: ["run-team"], queryFn: () => pulse.runTeam() })
  const RESPONDERS = (team.data ?? []).filter((u) => u.roles.some((r) => r === "pulse.responder" || r === "pulse.engineer" || r === "pulse.lead" || r === "pulse.analyst"))
  const [draft, setDraft] = useState<Record<string, { p?: string; b?: string }>>({})
  const pick = (w: { weekStart: string; primary: string; backup: string }, who: "p" | "b", v: string) => {
    const d = { p: draft[w.weekStart]?.p ?? w.primary, b: draft[w.weekStart]?.b ?? w.backup, [who]: v }
    setDraft((x) => ({ ...x, [w.weekStart]: d }))
    if (d.p && d.b) setWeek.mutate({ w: w.weekStart, p: d.p, b: d.b }, { onSuccess: () => setDraft((x) => { const n = { ...x }; delete n[w.weekStart]; return n }) })
  }
  const [editing, setEditing] = useState<Runbook | "new" | null>(null)
  const setWeek = useMutation({ mutationFn: (v: { w: string; p: string; b: string }) => pulse.setWeek(v.w, v.p, v.b), onSuccess: () => { toast.success("Rota updated"); void qc.invalidateQueries({ queryKey: ["oncall"] }) }, onError: (e) => toast.error(errorMessage(e)) })
  if (q.error) return <ErrorState error={q.error} />
  if (!q.data) return <LoadingRows rows={6} />
  const now = Date.now()
  return (
    <>
      <PageHeader title="On-call & runbooks" description="One person is on call each week, with a backup. Critical alerts go to them by SMS and email; if nobody acknowledges within 15 minutes, the backup is called, then the lead." />
      <Section title={<span className="flex items-center gap-2"><PhoneCall className="size-4" /> Rota</span>} description={can(P.ONCALL) ? "Change a week and both people are told" : "The lead manages the rota"}>
        <ul className="divide-y">{q.data.weeks.map((w) => { const start = Date.parse(w.weekStart); const current = start <= now && now < start + 7 * 86_400_000; const past = start + 7 * 86_400_000 <= now; return (
          <li key={w.weekStart} className={cn("flex flex-wrap items-center gap-3 px-5 py-3 text-sm", current && "bg-primary/5", past && "opacity-60")}>
            <span className="w-40"><span className="block font-medium">Week of {new Date(w.weekStart).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>{current && <ToneBadge tone="brand">This week</ToneBadge>}</span>
            {can(P.ONCALL) && !past ? <>
              <label className="flex items-center gap-2"><span className="text-xs text-muted-foreground">Primary</span><Select value={draft[w.weekStart]?.p ?? w.primary} onValueChange={(v) => pick(w, "p", v)}><SelectTrigger size="sm" className="w-44"><SelectValue placeholder="Choose" /></SelectTrigger><SelectContent>{RESPONDERS.map((u) => <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>)}</SelectContent></Select></label>
              <label className="flex items-center gap-2"><span className="text-xs text-muted-foreground">Backup</span><Select value={draft[w.weekStart]?.b ?? w.backup} onValueChange={(v) => pick(w, "b", v)}><SelectTrigger size="sm" className="w-44"><SelectValue placeholder="Choose" /></SelectTrigger><SelectContent>{(team.data ?? []).map((u) => <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>)}</SelectContent></Select></label>
            </> : <span className="text-muted-foreground">{w.primary ? <><PersonName id={w.primary} name={nameOf(w.primary)} className="font-medium text-foreground" /> · backup <PersonName id={w.backup} name={nameOf(w.backup)} /></> : "Nobody assigned"}</span>}
          </li>
        ) })}</ul>
      </Section>
      <Section id="runbooks" title={<span className="flex items-center gap-2"><BookOpen className="size-4" /> Runbooks</span>} description="Shown on every alert for that service. Short steps anyone on call can follow at 2 am." actions={can(P.HEALTH_MANAGE) && <Button size="sm" variant="outline" onClick={() => setEditing("new")}><Plus /> New runbook</Button>}>
        <div className="grid gap-px bg-border md:grid-cols-2">{q.data.runbooks.map((r) => (
          <article key={r.slug} className="space-y-2 bg-card p-5">
            <div className="flex items-start gap-2"><h3 className="flex-1 font-semibold">{r.title}</h3>{can(P.HEALTH_MANAGE) && <Button size="icon" variant="ghost" className="size-8" aria-label={`Edit ${r.title}`} onClick={() => setEditing(r)}><PenLine /></Button>}</div>
            <ol className="list-decimal space-y-1 pl-5 text-sm">{r.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
            <p className="text-[11px] text-muted-foreground">Updated by {firstName(r.updatedBy)} {rel(r.updatedAt)}</p>
          </article>
        ))}</div>
      </Section>
      {editing && <EditRunbook r={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </>
  )
}

function EditRunbook({ r, onClose }: { r: Runbook | null; onClose: () => void }) {
  const qc = useQueryClient()
  const [title, setTitle] = useState(r?.title ?? "")
  const [steps, setSteps] = useState((r?.steps ?? [""]).join("\n"))
  const go = useMutation({ mutationFn: () => pulse.saveRunbook(r?.slug ?? "", title, steps.split("\n")), onSuccess: () => { toast.success("Runbook saved"); void qc.invalidateQueries({ queryKey: ["oncall"] }); onClose() }, onError: (e) => toast.error(errorMessage(e)) })
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>{r ? "Edit runbook" : "New runbook"}</DialogTitle><DialogDescription>One step per line. Plain words; assume the reader just woke up.</DialogDescription></DialogHeader>
        <div className="space-y-3">
          <Field label="Title" htmlFor="rb-t"><Input id="rb-t" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Email isn't sending" /></Field>
          <Field label="Steps" htmlFor="rb-s"><Textarea id="rb-s" rows={8} value={steps} onChange={(e) => setSteps(e.target.value)} /></Field>
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={go.isPending} onClick={() => go.mutate()}>Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
