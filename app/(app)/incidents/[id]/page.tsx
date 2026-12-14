"use client"

/** One incident: the stage, who is in charge, the timeline, tasks and playbooks, updates to staff, and the review. */
import { use, useRef, useState } from "react"
import Link from "next/link"
import { useMutation, useQuery } from "@tanstack/react-query"
import { ArrowLeft, Download, ExternalLink, FileText, FlaskConical, Link2, Plus, Undo2 } from "lucide-react"
import { toast } from "sonner"
import { ToneBadge } from "@/components/common"
import { Callout, DetailState, Field } from "@/components/kit/detail"
import { PdfButton } from "@/components/kit/report"
import { IncidentSev, StageBadge, Stepper } from "@/components/pulse/incident-bits"
import { Comms, Review, Tasks, Timeline, useRefresh } from "@/components/pulse/incident-panels"
import { rel, Section, when } from "@/components/pulse/bits"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { errorMessage } from "@/lib/api-error"
import { pulse } from "@/lib/data"
import { P } from "@/lib/permissions"
import { STAGES, STAGE_LABEL, type IncidentStage } from "@/lib/pulse/respond-types"
import { useSession } from "@/lib/session"

const hours = (a: string | null, b: string | null) => (a && b ? `${Math.round(((Date.parse(b) - Date.parse(a)) / 3_600_000) * 10) / 10} h` : "—")

export default function IncidentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const { me, can } = useSession()
  const refresh = useRefresh(id)
  const q = useQuery({ queryKey: ["incident", id], queryFn: () => pulse.incident(id), refetchInterval: 20_000 })
  const team = useQuery({ queryKey: ["team"], queryFn: () => pulse.team(), enabled: can(P.INCIDENTS) })
  const [move, setMove] = useState<IncidentStage | null>(null)
  const [link, setLink] = useState(false)
  const printRef = useRef<HTMLDivElement>(null)
  const patch = useMutation({ mutationFn: (p: Parameters<typeof pulse.updateIncident>[1]) => pulse.updateIncident(id, p), onSuccess: refresh, onError: (e) => toast.error(errorMessage(e)) })
  const unlink = useMutation({ mutationFn: (l: string) => pulse.removeIncidentLink(id, l), onSuccess: refresh, onError: (e) => toast.error(errorMessage(e)) })
  if (!q.data) return <DetailState error={q.error} />
  const d = q.data
  const manage = can(P.INCIDENTS)
  const at = STAGES.indexOf(d.status)
  const isCommander = d.commanderId === me?.constituentId
  const closed = d.status === "closed"
  const exportMd = async () => { const r = await pulse.exportIncident(id); const url = URL.createObjectURL(new Blob([r.markdown], { type: "text/markdown" })); const a = document.createElement("a"); a.href = url; a.download = r.filename; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000) }
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="ghost" size="sm"><Link href="/incidents"><ArrowLeft /> Incidents</Link></Button>
        <span className="font-mono text-xs text-muted-foreground">{d.ref}</span>
        <h1 className="mr-auto text-xl font-semibold">{d.title}</h1>
        {d.drill && <ToneBadge tone="info" dot={false}><FlaskConical className="size-3" /> Game day</ToneBadge>}
        <IncidentSev s={d.severity} /><StageBadge s={d.status} />
      </div>
      <div ref={printRef} className="space-y-5">
        <div className="surface space-y-3 p-5">
          <Stepper status={d.status} />
          {d.summary && <p className="text-sm">{d.summary}</p>}
          {manage && <div className="flex flex-wrap gap-2 print:hidden">
            {!closed && at < 4 && <Button onClick={() => setMove(STAGES[at + 1])}>Move to {STAGE_LABEL[STAGES[at + 1]]}</Button>}
            {!closed && at >= 3 && <Button variant={at === 4 ? "default" : "outline"} onClick={() => setMove("closed")}>Close the incident</Button>}
            {!closed && at > 0 && <Button variant="ghost" onClick={() => setMove(STAGES[at - 1])}><Undo2 /> Back to {STAGE_LABEL[STAGES[at - 1]]}</Button>}
            {closed && can(P.POLICY) && <Button variant="outline" onClick={() => setMove("review")}><Undo2 /> Reopen</Button>}
            {d.reviewRequired && at >= 3 && !closed && !d.review?.publishedAt && <span className="self-center text-xs text-muted-foreground">Closing needs a published review.</span>}
          </div>}
          {closed && d.closedAt && <p className="text-xs text-muted-foreground">Closed {rel(d.closedAt)}.</p>}
        </div>
        {d.personalData && !closed && <Callout tone="warn" title="Personal data may be involved">Decide with the lead whether the Data Protection Commission and the people affected must be told, and write the decision on the incident. The playbooks have the steps.</Callout>}
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-4">
            <Tasks d={d} manage={manage} me={me?.constituentId} />
            <Timeline d={d} can={manage || d.taskList.some((t) => t.ownerId === me?.constituentId) || isCommander} />
            {manage && !closed && <Comms d={d} canPost={can(P.STATUS_POST)} />}
            <Review d={d} manage={manage && !closed} canPublish={manage && (isCommander || can(P.POLICY))} />
          </div>
          <aside className="space-y-4">
            <Section title="Details">
              <dl className="space-y-2.5 p-5 text-sm">
                <Row k="In charge">{manage && !closed ? <Select value={d.commanderId ?? ""} onValueChange={(v) => patch.mutate({ commanderId: v })}><SelectTrigger size="sm" className="h-8 w-44" aria-label="Commander"><SelectValue placeholder="Choose" /></SelectTrigger><SelectContent>{team.data?.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}</SelectContent></Select> : d.commander ?? "No one"}</Row>
                <Row k="Severity">{manage && !closed ? <Select value={d.severity} onValueChange={(v) => patch.mutate({ severity: v as typeof d.severity })}><SelectTrigger size="sm" className="h-8 w-44" aria-label="Severity"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="sev1">Sev 1</SelectItem><SelectItem value="sev2">Sev 2</SelectItem><SelectItem value="sev3">Sev 3</SelectItem></SelectContent></Select> : d.severity.toUpperCase()}</Row>
                <Row k="Services">{d.services.join(", ") || "None named"}</Row>
                <Row k="Opened by">{d.openedBy}</Row>
                <Row k="Started">{when(d.startedAt)}</Row><Row k="Opened">{when(d.openedAt)}</Row><Row k="Triaged">{when(d.triagedAt)}</Row><Row k="Contained">{when(d.containedAt)}</Row><Row k="Recovered">{when(d.recoveredAt)}</Row>
                <Row k="Time to notice">{hours(d.startedAt, d.openedAt)}</Row><Row k="Time to recover">{hours(d.openedAt, d.recoveredAt)}</Row>
              </dl>
            </Section>
            <Section title="Linked" description="Alerts, findings, deploys and status posts" actions={manage && !closed && <Button size="sm" variant="outline" onClick={() => setLink(true)}><Plus /> Link</Button>}>
              {d.links.length ? <ul className="divide-y">{d.links.map((l) => <li key={l.id} className="flex items-center gap-2 px-5 py-2.5 text-sm"><Link2 className="size-3.5 shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1"><span className="block truncate">{l.href ? <Link href={l.href} className="hover:underline">{l.label}</Link> : l.label}</span><span className="text-[11px] text-muted-foreground">{l.kind.replace("_", " ")}</span></span>{manage && !closed && <Button size="sm" variant="ghost" onClick={() => unlink.mutate(l.id)}>Unlink</Button>}</li>)}</ul> : <p className="p-5 text-sm text-muted-foreground">Nothing linked yet.</p>}
            </Section>
            <Section title="Paper trail" description="For the board, the Data Protection Commission or a review meeting">
              <div className="flex flex-wrap gap-2 p-5 print:hidden"><Button variant="outline" size="sm" onClick={() => void exportMd()}><FileText /> Markdown</Button><PdfButton target={() => printRef.current} fileName={`${d.ref} ${d.title}`} size="sm" /><Button variant="ghost" size="sm" onClick={() => window.print()}><Download /> Print</Button></div>
            </Section>
          </aside>
        </div>
      </div>
      {move && <MoveDialog id={id} to={move} from={d.status} onClose={() => setMove(null)} onDone={refresh} />}
      {link && <LinkDialog id={id} onClose={() => setLink(false)} onDone={refresh} />}
    </div>
  )
}
const Row = ({ k, children }: { k: string; children: React.ReactNode }) => <div className="flex items-center justify-between gap-3"><dt className="shrink-0 text-muted-foreground">{k}</dt><dd className="text-right">{children}</dd></div>

function MoveDialog({ id, to, from, onClose, onDone }: { id: string; to: IncidentStage; from: IncidentStage; onClose: () => void; onDone: () => void }) {
  const back = STAGES.indexOf(to) < STAGES.indexOf(from) || from === "closed"
  const [note, setNote] = useState("")
  const go = useMutation({ mutationFn: () => pulse.moveIncident(id, to, note), onSuccess: () => { toast.success(to === "closed" ? "Incident closed" : `Moved to ${STAGE_LABEL[to]}`); onDone(); onClose() }, onError: (e) => toast.error(errorMessage(e)) })
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>{from === "closed" ? "Reopen the incident" : to === "closed" ? "Close the incident" : back ? `Go back to ${STAGE_LABEL[to]}` : `Move to ${STAGE_LABEL[to]}`}</DialogTitle><DialogDescription>{back ? "Say why. It goes on the timeline." : "Add a short note for the timeline (optional)."}</DialogDescription></DialogHeader>
        <Field label={back ? "Why" : "Note"} htmlFor="mv-n"><Textarea id="mv-n" rows={3} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={go.isPending || (back && note.trim().length < 3)} onClick={() => go.mutate()}>Confirm</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function LinkDialog({ id, onClose, onDone }: { id: string; onClose: () => void; onDone: () => void }) {
  const [kind, setKind] = useState<"alert" | "finding" | "deploy" | "service" | "other">("alert")
  const [label, setLabel] = useState("")
  const [href, setHref] = useState("")
  const go = useMutation({ mutationFn: () => pulse.addIncidentLink(id, { kind, refId: href.trim() || label.trim(), label: label.trim(), href: href.trim().startsWith("/") ? href.trim() : null }), onSuccess: () => { onDone(); onClose() }, onError: (e) => toast.error(errorMessage(e)) })
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Link to the incident</DialogTitle><DialogDescription>Paste the page address inside Pulse (for example /alerts/…) and name it, so the timeline points to it.</DialogDescription></DialogHeader>
        <div className="space-y-3">
          <Field label="Kind" htmlFor="lk-k"><Select value={kind} onValueChange={(v) => setKind(v as typeof kind)}><SelectTrigger id="lk-k"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="alert">Alert</SelectItem><SelectItem value="finding">Finding</SelectItem><SelectItem value="deploy">Release</SelectItem><SelectItem value="service">Service</SelectItem><SelectItem value="other">Other</SelectItem></SelectContent></Select></Field>
          <Field label="Name" htmlFor="lk-l"><Input id="lk-l" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Repeated sign-in failures" /></Field>
          <Field label="Page in Pulse (optional)" htmlFor="lk-h"><Input id="lk-h" value={href} onChange={(e) => setHref(e.target.value)} placeholder="/alerts/…" /></Field>
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={go.isPending || !label.trim()} onClick={() => go.mutate()}><ExternalLink /> Link</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
