"use client"

/** One alert: GTAI's summary, what was done automatically, the runbook, notes, and closing it with a verdict. */
import { use, useState } from "react"
import Link from "next/link"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ArrowLeft, BookOpen, CheckCircle2, Hand, Server } from "lucide-react"
import { toast } from "sonner"
import { ToneBadge } from "@/components/common"
import { DetailState } from "@/components/kit/detail"
import { GtaiMark } from "@/components/floating-dock"
import { rel, Section, SEV, when } from "@/components/pulse/bits"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { pulse } from "@/lib/data"
import { errorMessage } from "@/lib/api-error"
import { ACTION_LABEL } from "@/lib/pulse/labels"
import { firstName, nameOf } from "@/lib/mock/seed"
import { OpenIncidentButton } from "@/components/pulse/open-incident-button"
import { AttackTimeline } from "@/components/pulse/defence-extras"
import { cn } from "@/lib/utils"
import { PersonName } from "@/components/person-avatar"

const VERDICTS = [{ id: "true_positive", label: "Real, handled" }, { id: "benign", label: "Real but harmless" }, { id: "false_positive", label: "False alarm" }] as const

export default function AlertPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ["alert", id], queryFn: () => pulse.alert(id) })
  const [note, setNote] = useState("")
  const [verdict, setVerdict] = useState<(typeof VERDICTS)[number]["id"]>("true_positive")
  const refresh = () => { for (const k of ["alert", "alerts", "overview", "tasks"]) void qc.invalidateQueries({ queryKey: [k] }) }
  const fail = (e: unknown) => toast.error(errorMessage(e))
  const ack = useMutation({ mutationFn: () => pulse.ackAlert(id), onSuccess: () => { toast.success("Acknowledged. Nobody else will be called."); refresh() }, onError: fail })
  const say = useMutation({ mutationFn: () => pulse.noteAlert(id, note), onSuccess: () => { setNote(""); refresh() }, onError: fail })
  const close = useMutation({ mutationFn: () => pulse.closeAlert(id, verdict, note), onSuccess: () => { toast.success("Alert closed"); setNote(""); refresh() }, onError: fail })
  if (!q.data) return <DetailState error={q.error} />
  const { alert: a, actions, runbook, rule } = q.data
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="ghost" size="sm"><Link href="/alerts"><ArrowLeft /> Alerts</Link></Button>
        <h1 className="mr-auto text-xl font-semibold">{a.title}</h1>
        <ToneBadge tone={SEV[a.severity].tone}>{SEV[a.severity].label}</ToneBadge>
        {a.status === "new" && <Button size="sm" onClick={() => ack.mutate()} disabled={ack.isPending}><Hand /> I&apos;m on it</Button>}
        {a.status !== "closed" && <OpenIncidentButton alert={{ id: a.id, title: a.title, severity: a.severity, kind: a.kind, subject: a.subject }} />}
        {a.serviceId && <Button asChild size="sm" variant="outline"><Link href={`/services/${a.serviceId}`}><Server /> Service</Link></Button>}
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <section className="surface space-y-2 p-5">
            <div className="flex items-center gap-2"><GtaiMark className="size-6" animated={false} /><p className="text-sm font-semibold">What happened</p><span className="text-[11px] text-muted-foreground">Plain summary of the alert&apos;s data</span></div>
            <p className="text-[15px] leading-relaxed">{a.summary}</p>
          </section>
          <Section title="What Pulse did">
            {actions.length === 0 ? <p className="p-5 text-sm text-muted-foreground">{a.kind === "health" ? "Pulse doesn't fix outages by itself. It alerted on-call and shows the runbook." : rule?.mode === "auto" ? "Nothing needed blocking." : `Rule ${a.rule} only alerts; nothing was blocked.`}</p> : (
              <ul className="divide-y text-sm">{actions.map((x) => <li key={x.id} className="flex flex-wrap items-center gap-3 px-5 py-3"><ToneBadge tone={x.mode === "auto" ? "brand" : "info"} dot={false}>{x.mode === "auto" ? "Automatic" : "By a person"}</ToneBadge><span className="min-w-0 flex-1">{ACTION_LABEL[x.kind]}: <span className="font-mono text-xs">{x.subject}</span></span><span className="text-xs text-muted-foreground">{x.liftedAt ? `lifted by ${firstName(x.liftedBy)}` : x.expiresAt && Date.parse(x.expiresAt) > Date.now() ? `until ${when(x.expiresAt)}` : "expired"}</span></li>)}</ul>
            )}
          </Section>
          {a.kind === "security" && /^(\d{1,3}\.){3}\d{1,3}$|@/.test(a.subject) && <AttackTimeline kind={a.subject.includes("@") ? "account" : "ip"} subject={a.subject} />}
          <Section title="Notes">
            <div className="space-y-3 p-5">
              {a.notes.length === 0 && <p className="text-sm text-muted-foreground">No notes yet.</p>}
              <ul className="space-y-2">{a.notes.map((n, i) => <li key={i} className="text-sm"><PersonName id={n.by} name={nameOf(n.by)} className="font-medium" /> <span className="text-xs text-muted-foreground">{rel(n.at)}</span><p>{n.text}</p></li>)}</ul>
              {a.status !== "closed" && <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (note.trim().length > 1) say.mutate() }}><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="What you found or did" aria-label="Note" /><Button type="submit" variant="outline" disabled={say.isPending || note.trim().length < 2}>Add note</Button></form>}
            </div>
          </Section>
        </div>
        <aside className="space-y-4">
          {a.status !== "closed" ? (
            <Section title="Close it">
              <div className="space-y-3 p-5">
                <div className="space-y-1.5">{VERDICTS.map((v) => <label key={v.id} className={cn("flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm", verdict === v.id && "border-primary bg-primary/5")}><input type="radio" name="verdict" className="accent-[color:var(--primary)]" checked={verdict === v.id} onChange={() => setVerdict(v.id)} />{v.label}</label>)}</div>
                <p className="text-[11px] text-muted-foreground">False alarms help tune the rule. Use the note box for what you found.</p>
                <Button className="w-full" disabled={close.isPending} onClick={() => close.mutate()}><CheckCircle2 /> Close alert</Button>
              </div>
            </Section>
          ) : <div className="surface p-5 text-sm"><p className="font-medium">Closed</p><p className="text-muted-foreground">{VERDICTS.find((v) => v.id === a.verdict)?.label ?? "Handled"} · {a.ackBy ? `by ${nameOf(a.ackBy)}` : ""}</p></div>}
          {runbook && (
            <Section title={<span className="flex items-center gap-2"><BookOpen className="size-4" /> {runbook.title}</span>}>
              <ol className="list-decimal space-y-1.5 py-4 pr-5 pl-9 text-sm">{runbook.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
            </Section>
          )}
          <Section title="Details">
            <dl className="space-y-2 p-5 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Type</dt><dd>{a.kind === "health" ? "Health" : "Security"}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Rule</dt><dd className="text-right">{rule ? `${rule.key} · ${rule.title}` : a.rule}</dd></div>
              {rule && <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Rule mode</dt><dd>{rule.mode.replace("_", " ")}</dd></div>}
              <div className="flex justify-between gap-3"><dt className="text-muted-foreground">About</dt><dd className="truncate font-mono text-xs">{a.subject}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Times seen</dt><dd>{a.count}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted-foreground">First / last</dt><dd>{when(a.firstAt)} / {when(a.lastAt)}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Acknowledged</dt><dd>{a.ackBy ? `${firstName(a.ackBy)} ${rel(a.ackAt)}` : "Not yet"}</dd></div>
            </dl>
          </Section>
        </aside>
      </div>
    </div>
  )
}
