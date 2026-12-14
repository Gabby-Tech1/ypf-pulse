"use client"

/** The working parts of an incident screen: timeline, tasks, updates to staff and the status page, and the review. */
import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { BookOpen, CheckCircle2, KeyRound, Megaphone, Plus, Send, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { Callout, Field } from "@/components/kit/detail"
import { GtaiMark } from "@/components/floating-dock"
import { rel, Section, when } from "@/components/pulse/bits"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { errorMessage } from "@/lib/api-error"
import { pulse } from "@/lib/data"
import type { IncidentDetail, ReviewInput } from "@/lib/pulse/respond-types"
import { cn } from "@/lib/utils"

const NONE = "none"
export const useRefresh = (id: string) => {
  const qc = useQueryClient()
  return () => { for (const k of ["incident", "incidents", "tasks", "notifications"]) void qc.invalidateQueries({ queryKey: k === "incident" ? [k, id] : [k] }) }
}
const fail = (e: unknown) => toast.error(errorMessage(e))

export function Timeline({ d, can }: { d: IncidentDetail; can: boolean }) {
  const refresh = useRefresh(d.id)
  const [text, setText] = useState("")
  const add = useMutation({ mutationFn: () => pulse.addIncidentNote(d.id, text), onSuccess: () => { setText(""); refresh() }, onError: fail })
  return (
    <Section title="Timeline" description="Everything that happened, in order. Nothing here can be edited or removed.">
      <ol className="space-y-3 p-5">{d.events.map((e) => (
        <li key={e.id} className="flex gap-3 text-sm"><span className={cn("mt-1.5 size-2 shrink-0 rounded-full", e.kind === "status" ? "bg-primary" : e.kind === "comms" ? "bg-sky-500" : e.kind === "note" ? "bg-amber-500" : "bg-muted-foreground/50")} /><span className="min-w-0"><span className="block whitespace-pre-line">{e.text}</span><span className="text-[11px] text-muted-foreground">{e.by} · {when(e.at)}</span></span></li>
      ))}</ol>
      {can && <form className="flex gap-2 border-t p-4" onSubmit={(ev) => { ev.preventDefault(); if (text.trim().length > 1) add.mutate() }}><Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a note to the timeline" aria-label="Note" /><Button type="submit" disabled={add.isPending || text.trim().length < 2}><Send /> Add</Button></form>}
    </Section>
  )
}

export function Tasks({ d, manage, me }: { d: IncidentDetail; manage: boolean; me?: string }) {
  const refresh = useRefresh(d.id)
  const team = useQuery({ queryKey: ["team"], queryFn: () => pulse.team(), enabled: manage })
  const pbs = useQuery({ queryKey: ["playbooks"], queryFn: () => pulse.playbooks() })
  const [title, setTitle] = useState("")
  const [owner, setOwner] = useState(NONE)
  const [pb, setPb] = useState("")
  const closed = d.status === "closed"
  const toggle = useMutation({ mutationFn: (v: { id: string; done: boolean }) => pulse.updateIncidentTask(d.id, v.id, { done: v.done }), onSuccess: refresh, onError: fail })
  const assign = useMutation({ mutationFn: (v: { id: string; ownerId: string | null }) => pulse.updateIncidentTask(d.id, v.id, { ownerId: v.ownerId }), onSuccess: refresh, onError: fail })
  const add = useMutation({ mutationFn: () => pulse.addIncidentTask(d.id, { title, ownerId: owner === NONE ? null : owner }), onSuccess: () => { setTitle(""); setOwner(NONE); refresh() }, onError: fail })
  const attach = useMutation({ mutationFn: () => pulse.attachPlaybook(d.id, pb), onSuccess: () => { toast.success("Playbook steps added as tasks"); setPb(""); refresh() }, onError: fail })
  const open = d.taskList.filter((t) => !t.done).length
  const available = pbs.data?.filter((p) => !d.playbooks.includes(p.key)) ?? []
  return (
    <Section title="Tasks" description={d.taskList.length ? `${d.taskList.length - open} of ${d.taskList.length} done. Ticking a step is recorded on the timeline.` : "Things to do, by hand or from a playbook"} actions={manage && !closed && available.length > 0 && <div className="flex gap-2"><Select value={pb} onValueChange={setPb}><SelectTrigger size="sm" className="w-52" aria-label="Playbook"><SelectValue placeholder="Add a playbook…" /></SelectTrigger><SelectContent>{available.map((p) => <SelectItem key={p.key} value={p.key}>{p.title}</SelectItem>)}</SelectContent></Select><Button size="sm" variant="outline" disabled={!pb || attach.isPending} onClick={() => attach.mutate()}><BookOpen /> Start</Button></div>}>
      {d.taskList.length > 0 && <ul className="divide-y">{d.taskList.map((t) => {
        const canTick = !closed && (manage || t.ownerId === me)
        return (
          <li key={t.id} className="flex items-start gap-3 px-5 py-3 text-sm">
            <input type="checkbox" className="mt-1 size-4 accent-[color:var(--primary)]" checked={t.done} disabled={!canTick || toggle.isPending} onChange={(e) => toggle.mutate({ id: t.id, done: e.target.checked })} aria-label={`Done: ${t.title}`} />
            <span className="min-w-0 flex-1"><span className={cn("block", t.done && "text-muted-foreground line-through")}>{t.title}</span>
              <span className="text-[11px] text-muted-foreground">{t.playbook ? `Playbook step ${t.step}` : t.source === "review" ? "Review follow-up" : "Added by hand"}{t.needsPin && <span className="ml-1.5 inline-flex items-center gap-0.5 font-medium text-amber-700 dark:text-amber-300"><KeyRound className="size-3" /> needs the approval PIN in the app that does it</span>}{t.done && t.doneBy ? ` · done by ${t.doneBy} ${rel(t.doneAt)}` : ""}</span></span>
            {manage && !closed ? <Select value={t.ownerId ?? NONE} onValueChange={(v) => assign.mutate({ id: t.id, ownerId: v === NONE ? null : v })}><SelectTrigger size="sm" className="h-8 w-40" aria-label={`Owner of ${t.title}`}><SelectValue /></SelectTrigger><SelectContent><SelectItem value={NONE}>No owner</SelectItem>{team.data?.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}</SelectContent></Select> : <span className="text-xs text-muted-foreground">{t.owner ?? "No owner"}</span>}
          </li>
        )
      })}</ul>}
      {manage && !closed && <form className="flex flex-wrap gap-2 border-t p-4" onSubmit={(ev) => { ev.preventDefault(); if (title.trim().length > 2) add.mutate() }}>
        <Input className="min-w-48 flex-1" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add a task" aria-label="New task" />
        <Select value={owner} onValueChange={setOwner}><SelectTrigger className="w-44" aria-label="Owner"><SelectValue /></SelectTrigger><SelectContent><SelectItem value={NONE}>No owner</SelectItem>{team.data?.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}</SelectContent></Select>
        <Button type="submit" disabled={add.isPending || title.trim().length < 3}><Plus /> Add</Button>
      </form>}
    </Section>
  )
}

export function Comms({ d, canPost }: { d: IncidentDetail; canPost: boolean }) {
  const refresh = useRefresh(d.id)
  const [state, setState] = useState<"investigating" | "identified" | "monitoring" | "resolved">("investigating")
  const [body, setBody] = useState("")
  const [post, setPost] = useState(canPost && !d.drill)
  const go = useMutation({ mutationFn: () => pulse.postIncidentUpdate(d.id, { state, body, post }), onSuccess: (r) => { setBody(""); toast[r.posted ? "success" : "info"](r.posted ? "Posted to the status page" : (r.reason ?? "Update recorded on the incident")); refresh() }, onError: fail })
  return (
    <Section title={<span className="flex items-center gap-2"><Megaphone className="size-4" /> Updates to staff</span>} description="Plain words, no technical detail. Tick the box to also put it on the status page.">
      <div className="space-y-3 p-5">
        {d.drill && <Callout tone="info" title="Game day">Updates are practice only: nothing is posted to the status page.</Callout>}
        <div className="flex flex-wrap gap-2"><Select value={state} onValueChange={(v) => setState(v as typeof state)}><SelectTrigger className="w-48" aria-label="State"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="investigating">Investigating</SelectItem><SelectItem value="identified">Identified</SelectItem><SelectItem value="monitoring">Monitoring</SelectItem><SelectItem value="resolved">Resolved</SelectItem></SelectContent></Select></div>
        <Textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="e.g. Some people can't sign in to People. We're working on it." aria-label="Update" />
        <div className="flex flex-wrap items-center gap-3">
          {canPost && <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[color:var(--primary)]" checked={post} onChange={(e) => setPost(e.target.checked)} /> Also post to the status page</label>}
          {post && !d.statusPageConnected && <span className="text-xs text-amber-700 dark:text-amber-300">The status page isn&apos;t connected, so this stays on the incident.</span>}
          <Button className="ml-auto" disabled={go.isPending || body.trim().length < 10} onClick={() => go.mutate()}><Send /> {post ? "Post update" : "Record update"}</Button>
        </div>
      </div>
    </Section>
  )
}

export function Review({ d, manage, canPublish }: { d: IncidentDetail; manage: boolean; canPublish: boolean }) {
  const refresh = useRefresh(d.id)
  const team = useQuery({ queryKey: ["team"], queryFn: () => pulse.team(), enabled: manage })
  const r = d.review
  const [form, setForm] = useState<ReviewInput>({ whatHappened: r?.whatHappened ?? "", impact: r?.impact ?? "", wentWell: r?.wentWell ?? "", toChange: r?.toChange ?? "", followUps: (r?.followUps ?? []).map((f) => ({ title: f.title, kind: f.kind, ownerId: f.ownerId })), aiDrafted: r?.aiDrafted })
  const [next, setNext] = useState("")
  const published = !!r?.publishedAt
  const save = useMutation({ mutationFn: () => pulse.saveIncidentReview(d.id, form), onSuccess: () => { toast.success("Review saved"); refresh() }, onError: fail })
  const draft = useMutation({ mutationFn: () => pulse.draftIncidentReview(d.id), onSuccess: (x) => { setForm({ ...x, followUps: x.followUps.map((f) => ({ ...f, ownerId: null })), aiDrafted: true }); toast.info("Draft ready. Read it, fix it, then save.") }, onError: fail })
  const publish = useMutation({ mutationFn: async () => { await pulse.saveIncidentReview(d.id, form); await pulse.publishIncidentReview(d.id) }, onSuccess: () => { toast.success("Review published"); refresh() }, onError: fail })
  const set = (k: keyof ReviewInput, v: string) => setForm((f) => ({ ...f, [k]: v }))
  const early = ["detect", "triage", "contain"].includes(d.status)
  if (early && !r) return <Section id="review" title="Review" description="Starts once the incident is recovered"><p className="p-5 text-sm text-muted-foreground">After the problem is fixed, the team writes down what happened and what to change. {d.reviewRequired ? "This incident can't be closed until its review is published." : "This one doesn't need a review to close."}</p></Section>
  const field = (k: "whatHappened" | "impact" | "wentWell" | "toChange", label: string, hint: string) => <Field label={label} hint={hint} htmlFor={`rv-${k}`}><Textarea id={`rv-${k}`} rows={3} value={form[k]} disabled={published || !manage} onChange={(e) => set(k, e.target.value)} /></Field>
  return (
    <Section id="review" title="Review" description="Blameless: what happened and what to change, not who to blame." actions={manage && !published && <Button size="sm" variant="outline" disabled={draft.isPending} onClick={() => draft.mutate()}><GtaiMark className="size-4" animated={draft.isPending} /> Draft with GTAI</Button>}>
      <div className="space-y-4 p-5">
        {published ? <Callout tone="info" title={`Published by ${r?.publishedBy} ${rel(r?.publishedAt)}`}>This review is a record and can&apos;t be changed.</Callout> : form.aiDrafted && <Callout tone="info" title="Drafted by GTAI from the incident record">Check every line; it can be wrong. Your edits are what gets published.</Callout>}
        {field("whatHappened", "What happened", "In time order, in plain words")}
        {field("impact", "Impact", "Who or what was affected, and for how long")}
        {field("wentWell", "What went well", "")}
        {field("toChange", "What to change", "")}
        <div className="space-y-2">
          <p className="text-sm font-medium">Follow-ups</p>
          <ul className="space-y-1.5">{form.followUps.map((f, i) => (
            <li key={i} className="flex flex-wrap items-center gap-2 text-sm"><span className="min-w-0 flex-1">{f.title}</span>
              {published ? <span className="text-xs text-muted-foreground">{r?.followUps[i]?.createdRef === "task" ? "Became a task" : `Finding ${r?.followUps[i]?.createdRef}`}</span> : <>
                <Select value={f.kind} onValueChange={(v) => setForm((x) => ({ ...x, followUps: x.followUps.map((y, j) => (j === i ? { ...y, kind: v as "task" | "finding" } : y)) }))}><SelectTrigger size="sm" className="h-8 w-28" aria-label="Kind"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="task">Task</SelectItem><SelectItem value="finding">Finding</SelectItem></SelectContent></Select>
                <Select value={f.ownerId ?? NONE} onValueChange={(v) => setForm((x) => ({ ...x, followUps: x.followUps.map((y, j) => (j === i ? { ...y, ownerId: v === NONE ? null : v } : y)) }))}><SelectTrigger size="sm" className="h-8 w-36" aria-label="Owner"><SelectValue /></SelectTrigger><SelectContent><SelectItem value={NONE}>No owner</SelectItem>{team.data?.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}</SelectContent></Select>
                <Button size="icon" variant="ghost" className="size-8" aria-label={`Remove ${f.title}`} onClick={() => setForm((x) => ({ ...x, followUps: x.followUps.filter((_, j) => j !== i) }))}><Trash2 /></Button></>}
            </li>
          ))}</ul>
          {!published && manage && <form className="flex gap-2" onSubmit={(ev) => { ev.preventDefault(); if (next.trim().length > 2) { setForm((x) => ({ ...x, followUps: [...x.followUps, { title: next.trim(), kind: "task", ownerId: null }] })); setNext("") } }}><Input value={next} onChange={(e) => setNext(e.target.value)} placeholder="Add a follow-up (becomes a task or a finding when published)" aria-label="New follow-up" /><Button type="submit" variant="outline"><Plus /> Add</Button></form>}
          {!d.findingsConnected && !published && form.followUps.some((f) => f.kind === "finding") && <p className="text-xs text-amber-700 dark:text-amber-300">Findings aren&apos;t connected, so a finding follow-up becomes a task.</p>}
        </div>
        {!published && manage && <div className="flex flex-wrap justify-end gap-2"><Button variant="outline" disabled={save.isPending} onClick={() => save.mutate()}>Save draft</Button>{canPublish && <Button disabled={publish.isPending} onClick={() => publish.mutate()}><CheckCircle2 /> Publish review</Button>}</div>}
      </div>
    </Section>
  )
}
