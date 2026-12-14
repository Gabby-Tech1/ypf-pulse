"use client"

/** One finding: what it means for YPF, how to fix it, and the path to a verified close. */
import { use, useState } from "react"
import Link from "next/link"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ArrowLeft, CheckCircle2, Github, KeyRound, Play, RefreshCw, ShieldOff, Wrench, XCircle } from "lucide-react"
import { toast } from "sonner"
import { ToneBadge } from "@/components/common"
import { Callout, DetailState, Field } from "@/components/kit/detail"
import { GtaiMark } from "@/components/floating-dock"
import { daysUntil, FSTATUS, rel, Section, SEV, when } from "@/components/pulse/bits"
import { useStepUp } from "@/components/step-up"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { pulse } from "@/lib/data"
import { errorMessage, isStepUpError } from "@/lib/api-error"
import { nameOf } from "@/lib/mock/seed"
import { P } from "@/lib/permissions"
import { AiHelp, IS_API, OwnerSelect } from "@/components/pulse/exposure-extras"
import { exposureExtra } from "@/lib/api/pulse/exposure"
import { ApiError } from "@/lib/api-error"
import { useSession } from "@/lib/session"
import { cn } from "@/lib/utils"
import { PersonName } from "@/components/person-avatar"

export default function FindingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const qc = useQueryClient()
  const { me, can } = useSession()
  const withStepUp = useStepUp()
  const q = useQuery({ queryKey: ["finding", id], queryFn: () => pulse.finding(id) })
  const [note, setNote] = useState("")
  const [rotated, setRotated] = useState(false)
  const [issueLink, setIssueLink] = useState<string | null>(null)
  const [pr, setPr] = useState("")
  const [exception, setException] = useState<"risk" | "fp" | null>(null)
  const refresh = () => { for (const k of ["finding", "findings", "overview", "tasks"]) void qc.invalidateQueries({ queryKey: [k] }) }
  const fail = (e: unknown) => { if (!isStepUpError(e)) toast.error(errorMessage(e)) }
  const update = useMutation({ mutationFn: (p: Parameters<typeof pulse.updateFinding>[1]) => pulse.updateFinding(id, p), onSuccess: () => { setNote(""); refresh() }, onError: fail })
  const verify = useMutation({ mutationFn: () => pulse.verifyScan(id), onSuccess: (r) => { toast[r.closed ? "success" : "info"]((r as { message?: string }).message ?? (r.closed ? "Verify scan clean. Closed." : "The scan still finds it. It stays open.")); refresh() }, onError: fail })
  const issue = useMutation({ mutationFn: () => pulse.createIssue(id), onSuccess: (n) => { toast.success(`GitHub issue #${n} created`); refresh() }, onError: (e) => { if (e instanceof ApiError && e.code === "GITHUB_NOT_CONNECTED") { setIssueLink(""); toast.info(e.message) } else fail(e) } })
  const link = useMutation({ mutationFn: (url: string) => exposureExtra.linkIssue(id, url), onSuccess: (r) => { toast.success(`Issue #${r.number} linked`); setIssueLink(null); refresh() }, onError: fail })
  if (!q.data) return <DetailState error={q.error} />
  const f = q.data
  const open = ["open", "in_progress", "fixed_pending_verify"].includes(f.status)
  const mine = f.owner === me?.constituentId
  const canEdit = mine || can(P.FALSE_POSITIVE)
  const n = daysUntil(f.dueAt)
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="ghost" size="sm"><Link href="/findings"><ArrowLeft /> Findings</Link></Button>
        <span className="font-mono text-xs text-muted-foreground">{f.ref}</span>
        <h1 className="mr-auto text-xl font-semibold">{f.title}</h1>
        <ToneBadge tone={SEV[f.severity].tone}>{SEV[f.severity].label}</ToneBadge>
        <ToneBadge tone={FSTATUS[f.status].tone} dot={false}>{FSTATUS[f.status].label}</ToneBadge>
      </div>
      {open && n < 0 && <Callout tone="warn" title={`${-n} days past the deadline`}>The lead has been told. Fix it, or ask the lead to accept the risk for a while with a reason.</Callout>}
      {f.status === "fixed_pending_verify" && <Callout tone="info" title="Marked fixed. Waiting for the verify scan.">It closes only when the scan no longer finds it. Run it now, or it runs tonight.</Callout>}
      {f.status === "risk_accepted" && f.risk && <Callout tone="info" title={`Risk accepted until ${new Date(f.risk.expiresAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`}>{f.risk.reason}. Meanwhile: {f.risk.control}. Approved by {nameOf(f.risk.approvedBy)}.</Callout>}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <section className="surface space-y-4 p-5">
            <div className="flex items-center gap-2"><GtaiMark className="size-6" animated={false} /><p className="text-sm font-semibold">{IS_API ? "What it means" : "What this means for YPF"}</p></div>
            <p className="text-[15px] leading-relaxed">{f.impact}</p>
            <div className="space-y-1.5"><p className="flex items-center gap-2 text-sm font-semibold"><Wrench className="size-4" /> How to fix it</p><div className="space-y-1 rounded-xl bg-muted/50 p-3 text-sm whitespace-pre-line">{f.fix}</div></div>
            <p className="text-[11px] text-muted-foreground">{IS_API ? "From the scanner or the person who reported it. Use AI help below for a plain-language explanation." : "Explanation drafted by GTAI from the scanner's report and YPF's setup. Check it before relying on it."}</p>
          </section>
          {open && canEdit && (
            <Section title="Work on it">
              <div className="space-y-3 p-5">
                {f.kind === "secret" && f.status !== "fixed_pending_verify" && (
                  <label className="flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/5 p-3 text-sm"><input type="checkbox" className="mt-0.5 size-4 accent-[color:var(--primary)]" checked={rotated} onChange={(e) => setRotated(e.target.checked)} /><span><span className="font-medium"><KeyRound className="mr-1 inline size-4" />I rotated this secret at the provider</span><span className="block text-xs text-muted-foreground">Deleting it from the code isn&apos;t enough: anyone who saw it can still use it. Pulse never stores the secret itself.</span></span></label>
                )}
                <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional): what you changed, the PR…" aria-label="Note" />
                <div className="flex flex-wrap gap-2">
                  {f.status === "open" && <Button variant="outline" disabled={update.isPending} onClick={() => update.mutate({ status: "in_progress", note })}><Play /> Start work</Button>}
                  {f.status !== "fixed_pending_verify" && <Button disabled={update.isPending} onClick={() => update.mutate({ status: "fixed_pending_verify", note, rotated })}><CheckCircle2 /> Mark fixed</Button>}
                  {can(P.SCANS_RUN) && <Button variant="outline" disabled={verify.isPending} onClick={() => verify.mutate()}><RefreshCw className={cn(verify.isPending && "animate-spin")} /> Run verify scan</Button>}
                  {!f.issue && <Button variant="ghost" disabled={issue.isPending} onClick={() => issue.mutate()}><Github /> Create GitHub issue</Button>}
                  {note.trim() && <Button variant="ghost" onClick={() => update.mutate({ note })}>Add note only</Button>}
                </div>
                {issueLink !== null && <div className="flex gap-2"><Input value={issueLink} onChange={(e) => setIssueLink(e.target.value)} placeholder="Paste the GitHub issue link you created" aria-label="GitHub issue link" /><Button disabled={link.isPending || !issueLink.trim()} onClick={() => link.mutate(issueLink.trim())}>Link it</Button></div>}
                {IS_API && !f.prUrl && <div className="flex gap-2"><Input value={pr} onChange={(e) => setPr(e.target.value)} placeholder="Pull request link (optional)" aria-label="Pull request link" /><Button variant="outline" disabled={update.isPending || !pr.trim()} onClick={() => update.mutate({ prUrl: pr.trim() } as never, { onSuccess: () => setPr("") })}>Link PR</Button></div>}
              </div>
            </Section>
          )}
          {IS_API && <AiHelp id={id} />}
          <Section title="History">
            <ol className="space-y-2.5 p-5">{[...f.events].reverse().map((e, i) => <li key={i} className="flex gap-3 text-sm"><span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary/60" /><span><PersonName id={e.by} name={nameOf(e.by)} className="font-medium" /> · {e.text}<span className="block text-[11px] text-muted-foreground">{when(e.at)}</span></span></li>)}</ol>
          </Section>
        </div>
        <aside className="space-y-4">
          <Section title="Details">
            <dl className="space-y-2.5 p-5 text-sm">
              <Row k="Owner">{can(P.FALSE_POSITIVE) && open ? <OwnerSelect small value={f.owner} onChange={(v) => update.mutate({ owner: v })} /> : nameOf(f.owner)}</Row>
              <Row k="Deadline">{new Date(f.dueAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}{open && <span className={cn("block text-xs", n < 0 ? "text-red-600" : "text-muted-foreground")}>{n < 0 ? `${-n} days late` : `in ${n} days`}</span>}</Row>
              <Row k="Why this severity"><span className="text-xs">{f.severityReason}</span></Row>
              <Row k="Asset">{f.asset?.name}</Row>
              <Row k="Where"><span className="font-mono text-xs break-all">{f.location}</span></Row>
              {f.cve.length > 0 && <Row k="CVE"><span className="font-mono text-xs">{f.cve.join(", ")}</span></Row>}
              {f.cwe.length > 0 && <Row k="Weakness type"><span className="font-mono text-xs">{f.cwe.join(", ")}</span></Row>}
              <Row k="Found by">{f.sources.join(", ")}</Row>
              <Row k="First seen">{rel(f.firstSeen)}</Row>
              <Row k="Last seen">{rel(f.lastSeen)}</Row>
              {f.issue && <Row k="GitHub">{f.issueUrl ? <a className="underline" href={f.issueUrl} target="_blank" rel="noreferrer">issue #{f.issue}</a> : `issue #${f.issue}`}</Row>}
              {f.prUrl && <Row k="Pull request"><a className="underline" href={f.prUrl} target="_blank" rel="noreferrer">open</a></Row>}
            </dl>
          </Section>
          {open && (can(P.RISK_ACCEPT) || can(P.FALSE_POSITIVE)) && (
            <Section title="Exceptions" description="Nobody can approve an exception on their own finding">
              <div className="flex flex-col gap-2 p-5">
                {can(P.RISK_ACCEPT) && <Button variant="outline" disabled={mine} onClick={() => setException("risk")}><ShieldOff /> Accept the risk for a while</Button>}
                {can(P.FALSE_POSITIVE) && <Button variant="ghost" disabled={mine} onClick={() => setException("fp")}><XCircle /> Not a real problem</Button>}
                {mine && <p className="text-[11px] text-muted-foreground">This one is yours, so another person must decide.</p>}
              </div>
            </Section>
          )}
        </aside>
      </div>
      {exception && <Exception kind={exception} id={id} severity={f.severity} onClose={() => setException(null)} onDone={refresh} withStepUp={withStepUp} />}
    </div>
  )
}

const Row = ({ k, children }: { k: string; children: React.ReactNode }) => <div className="flex justify-between gap-3"><dt className="shrink-0 text-muted-foreground">{k}</dt><dd className="text-right">{children}</dd></div>

function Exception({ kind, id, severity, onClose, onDone, withStepUp }: { kind: "risk" | "fp"; id: string; severity: string; onClose: () => void; onDone: () => void; withStepUp: ReturnType<typeof useStepUp> }) {
  const [reason, setReason] = useState("")
  const [control, setControl] = useState("")
  const [days, setDays] = useState("60")
  const go = useMutation({
    mutationFn: () => (kind === "risk" ? withStepUp(() => pulse.acceptRisk(id, { reason, control, days: Number(days) }), "Accept a security risk") : pulse.falsePositive(id, reason)),
    onSuccess: () => { toast.success(kind === "risk" ? "Risk accepted. It comes back when it expires." : "Marked as not a real problem"); onDone(); onClose() },
    onError: (e) => { if (!isStepUpError(e)) toast.error(errorMessage(e)) },
  })
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>{kind === "risk" ? "Accept the risk for a while" : "Not a real problem"}</DialogTitle><DialogDescription>{kind === "risk" ? `Up to 180 days, with a reason and something that reduces the risk meanwhile.${severity === "critical" ? " Critical risks also need the Executive Director." : ""} Needs your PIN.` : "Only for scanner mistakes. The exact same finding is then ignored; anything new still shows."}</DialogDescription></DialogHeader>
        <div className="space-y-3">
          <Field label="Why" htmlFor="ex-r"><Textarea id="ex-r" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
          {kind === "risk" && <div className="grid grid-cols-[1fr_100px] gap-3"><Field label="What reduces the risk meanwhile" htmlFor="ex-c"><Input id="ex-c" value={control} onChange={(e) => setControl(e.target.value)} /></Field><Field label="Days" htmlFor="ex-d"><Input id="ex-d" inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, ""))} /></Field></div>}
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={go.isPending} onClick={() => go.mutate()}>{kind === "risk" ? <><KeyRound /> Accept with PIN</> : "Mark it"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
