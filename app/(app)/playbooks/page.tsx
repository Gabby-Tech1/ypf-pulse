"use client"

/** Playbooks: step-by-step guides for the problems the team meets. Attached to an incident, each step becomes a task. */
import { useState } from "react"
import { useRouter } from "next/navigation"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { BookOpen, FlaskConical, KeyRound, PenLine, Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { ErrorState, LoadingRows, PageHeader } from "@/components/common"
import { Field } from "@/components/kit/detail"
import { rel } from "@/components/pulse/bits"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { errorMessage } from "@/lib/api-error"
import { pulse } from "@/lib/data"
import { P } from "@/lib/permissions"
import type { Playbook, PlaybookStep } from "@/lib/pulse/respond-types"
import { useSession } from "@/lib/session"

const OWNERS: PlaybookStep["owner"][] = ["lead", "responder", "analyst", "engineer", "anyone"]
const KINDS = ["service", "credit", "job", "backup", "integrity", "attack", "finding", "device", "account", "expiry", "other"]

export default function PlaybooksPage() {
  const { can } = useSession()
  const router = useRouter()
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ["playbooks"], queryFn: () => pulse.playbooks() })
  const [edit, setEdit] = useState<Playbook | "new" | null>(null)
  const drill = useMutation({ mutationFn: (key: string) => pulse.startGameDay(key), onSuccess: (r) => { void qc.invalidateQueries({ queryKey: ["incidents"] }); toast.success("Game day started. Nothing here is real."); router.push(`/incidents/${r.id}`) }, onError: (e) => toast.error(errorMessage(e)) })
  if (q.error) return <ErrorState error={q.error} />
  if (!q.data) return <LoadingRows rows={6} />
  return (
    <>
      <PageHeader title="Playbooks" description="What to do, in order, for the problems we expect. Start one inside an incident and each step becomes a task that is ticked off and recorded. Steps that change access or money say so: whoever does them needs their approval PIN." actions={can(P.INCIDENTS) && <Button onClick={() => setEdit("new")}><Plus /> New playbook</Button>} />
      <div className="grid gap-4 lg:grid-cols-2">{q.data.map((p) => (
        <article key={p.key} id={p.key} className="surface space-y-3 p-5">
          <div className="flex items-start gap-2"><BookOpen className="mt-0.5 size-4 text-primary" /><div className="min-w-0 flex-1"><h2 className="font-semibold">{p.title}</h2><p className="text-xs text-muted-foreground">{p.description}</p></div>
            {can(P.INCIDENTS) && <><Button size="icon" variant="ghost" className="size-8" aria-label={`Practise ${p.title}`} title="Practise as a game day" disabled={drill.isPending} onClick={() => drill.mutate(p.key)}><FlaskConical /></Button><Button size="icon" variant="ghost" className="size-8" aria-label={`Edit ${p.title}`} onClick={() => setEdit(p)}><PenLine /></Button></>}</div>
          <ol className="list-decimal space-y-1.5 pl-5 text-sm">{p.steps.map((s, i) => <li key={i}>{s.text}{s.needsPin && <span className="ml-1.5 inline-flex items-center gap-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300"><KeyRound className="size-3" /> PIN</span>}<span className="ml-1.5 text-[11px] text-muted-foreground">({s.owner})</span></li>)}</ol>
          <p className="text-[11px] text-muted-foreground">Suggested for: {p.alertKinds.join(", ") || "any problem"} · version {p.version}{p.updatedBy ? ` · ${p.updatedBy}, ${rel(p.updatedAt)}` : ""}</p>
        </article>
      ))}</div>
      {edit && <EditPlaybook p={edit === "new" ? null : edit} onClose={() => setEdit(null)} />}
    </>
  )
}

function EditPlaybook({ p, onClose }: { p: Playbook | null; onClose: () => void }) {
  const qc = useQueryClient()
  const [title, setTitle] = useState(p?.title ?? "")
  const [description, setDescription] = useState(p?.description ?? "")
  const [kinds, setKinds] = useState<string[]>(p?.alertKinds ?? [])
  const [steps, setSteps] = useState<PlaybookStep[]>(p?.steps ?? [{ text: "", owner: "responder", needsPin: false }])
  const set = (i: number, patch: Partial<PlaybookStep>) => setSteps((s) => s.map((x, j) => (j === i ? { ...x, ...patch } : x)))
  const go = useMutation({ mutationFn: () => pulse.savePlaybook(p?.key ?? "", { title, description, alertKinds: kinds, steps: steps.filter((s) => s.text.trim()).map((s) => ({ ...s, text: s.text.trim() })) }), onSuccess: () => { toast.success("Playbook saved"); void qc.invalidateQueries({ queryKey: ["playbooks"] }); onClose() }, onError: (e) => toast.error(errorMessage(e)) })
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>{p ? "Edit playbook" : "New playbook"}</DialogTitle><DialogDescription>Plain words; assume the reader has just been woken up. Every change is recorded.</DialogDescription></DialogHeader>
        <div className="space-y-3">
          <Field label="Title" htmlFor="pb-t"><Input id="pb-t" value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
          <Field label="What it is for" htmlFor="pb-d"><Input id="pb-d" value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
          <div className="space-y-1.5"><p className="text-sm font-medium">Suggest it for these kinds of alert</p><div className="flex flex-wrap gap-1.5">{KINDS.map((k) => <button type="button" key={k} aria-pressed={kinds.includes(k)} onClick={() => setKinds((x) => (x.includes(k) ? x.filter((y) => y !== k) : [...x, k]))} className={`rounded-full px-2.5 py-1 text-xs ring-1 ${kinds.includes(k) ? "bg-primary text-primary-foreground ring-primary" : "ring-border"}`}>{k}</button>)}</div></div>
          <div className="space-y-2"><p className="text-sm font-medium">Steps</p>{steps.map((s, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2"><span className="w-5 text-xs text-muted-foreground">{i + 1}</span><Input className="min-w-56 flex-1" value={s.text} onChange={(e) => set(i, { text: e.target.value })} aria-label={`Step ${i + 1}`} />
              <Select value={s.owner} onValueChange={(v) => set(i, { owner: v as PlaybookStep["owner"] })}><SelectTrigger size="sm" className="w-28" aria-label="Who"><SelectValue /></SelectTrigger><SelectContent>{OWNERS.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent></Select>
              <label className="flex items-center gap-1 text-xs"><input type="checkbox" className="size-3.5 accent-[color:var(--primary)]" checked={s.needsPin} onChange={(e) => set(i, { needsPin: e.target.checked })} /> PIN</label>
              <Button size="icon" variant="ghost" className="size-8" aria-label={`Remove step ${i + 1}`} onClick={() => setSteps((x) => x.filter((_, j) => j !== i))}><Trash2 /></Button></div>
          ))}<Button type="button" variant="outline" size="sm" onClick={() => setSteps((x) => [...x, { text: "", owner: "responder", needsPin: false }])}><Plus /> Add a step</Button></div>
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={go.isPending} onClick={() => go.mutate()}>Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
