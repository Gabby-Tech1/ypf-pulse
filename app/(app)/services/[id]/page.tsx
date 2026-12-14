"use client"

/** One service: its checks, the last hour, 30 days, the runbook, alerts and releases. */
import { use, useState } from "react"
import Link from "next/link"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ArrowLeft, BookOpen, CheckCircle2, ExternalLink, Megaphone, Pencil, RefreshCw, Rocket, Trash2, XCircle } from "lucide-react"
import { toast } from "sonner"
import { ToneBadge } from "@/components/common"
import { DetailState } from "@/components/kit/detail"
import { avgUptime, minuteLabel, msFormat, rel, Section, SEV, Spark, StateDot, STATE, UptimeBars, when } from "@/components/pulse/bits"
import { Button } from "@/components/ui/button"
import { RemoveServiceDialog, ServiceDialog } from "@/components/pulse/service-form"
import { pulse, runAdmin } from "@/lib/data"
import { P } from "@/lib/permissions"
import { useSession } from "@/lib/session"
import { errorMessage } from "@/lib/api-error"
import { firstName, nameOf } from "@/lib/mock/seed"
import { cn } from "@/lib/utils"
import { PersonName } from "@/components/person-avatar"

export default function ServicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ["service", id], queryFn: () => pulse.service(id) })
  const { can } = useSession()
  const [done, setDone] = useState<number[]>([])
  const [editing, setEditing] = useState(false)
  const [removing, setRemoving] = useState(false)
  const refresh = () => { void qc.invalidateQueries({ queryKey: ["service", id] }); void qc.invalidateQueries({ queryKey: ["services"] }); void qc.invalidateQueries({ queryKey: ["overview"] }); void qc.invalidateQueries({ queryKey: ["alerts"] }); void qc.invalidateQueries({ queryKey: ["tasks"] }) }
  const check = useMutation({ mutationFn: () => pulse.checkNow(id), onSuccess: (s) => { toast[s.state === "up" ? "success" : "info"](s.state === "up" ? `${s.name} is up` : `${s.name} is still ${STATE[s.state].label.toLowerCase()}`); refresh() }, onError: (e) => toast.error(errorMessage(e)) })
  const restarted = useMutation({
    mutationFn: async (alertId: string) => { await pulse.noteAlert(alertId, "Restarted the app (runbook step)"); return pulse.checkNow(id) },
    onSuccess: (s) => { toast[s.state === "up" ? "success" : "info"](s.state === "up" ? `${s.name} is back up. The alert closed itself.` : "Still down. Try the next runbook step."); refresh() },
    onError: (e) => toast.error(errorMessage(e)),
  })
  if (!q.data) return <DetailState error={q.error} />
  const { service: s, runbook, alerts, deploys, maintenance } = q.data
  const openAlert = alerts.find((a) => a.status !== "closed" && a.rule === "Down")
  const avg = s.uptime?.d30 ?? avgUptime(s.days)
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <Button asChild variant="ghost" size="sm"><Link href="/services"><ArrowLeft /> Status board</Link></Button>
        <StateDot state={s.state} className="size-3" />
        <h1 className="mr-auto text-xl font-semibold">{s.name}</h1>
        <ToneBadge tone={STATE[s.state].tone}>{STATE[s.state].label} {rel(s.since)}</ToneBadge>
        <Button size="sm" variant="outline" disabled={check.isPending} onClick={() => check.mutate()}><RefreshCw className={cn(check.isPending && "animate-spin")} /> Check now</Button>
        {s.url && s.url !== "internal" && !s.internal && <Button asChild size="sm" variant="ghost"><a href={s.url} target="_blank" rel="noreferrer"><ExternalLink /> Open</a></Button>}
        {runAdmin && can(P.HEALTH_MANAGE) && <Button size="sm" variant="outline" onClick={() => setEditing(true)}><Pencil /> Edit</Button>}
        {runAdmin && can(P.HEALTH_MANAGE) && (can(P.ALERTS) || can(P.FINDINGS_ALL)) && <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setRemoving(true)}><Trash2 /> Remove</Button>}
      </div>
      {s.state === "down" && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-red-500/30 bg-red-500/5 p-4 text-sm">
          <XCircle className="size-5 text-red-600" /><p className="min-w-0 flex-1"><strong>{s.name} is down.</strong> Follow the runbook below. Staff haven&apos;t been told unless there&apos;s a status post.</p>
          <Button asChild size="sm" variant="outline"><Link href={`/status?new=1&service=${s.id}`}><Megaphone /> Tell staff</Link></Button>
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <Section title="Last hour" description={`Response time each minute; red = failed check. Target ${s.p95TargetMs.toLocaleString()} ms.`}>
            <div className="p-5">{s.state === "unknown" ? <p className="flex h-20 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">Not checked yet. The first result appears within a minute.</p> : <Spark values={s.latency} height={80} tone={s.state === "degraded" ? "#f59e0b" : undefined} label={minuteLabel(s.latency.length)} format={msFormat} name={`${s.name} response time, last hour`} />}<div className="mt-1 flex justify-between text-[11px] text-muted-foreground"><span>60 min ago</span><span>now</span></div></div>
          </Section>
          <Section title="Last 30 days" description={`${avg === null ? "No checks yet" : `${avg.toFixed(2)}% uptime`} · target ${s.uptimeTarget}%`}>
            <div className="p-5"><UptimeBars days={s.days} target={s.uptimeTarget} /><div className="mt-1 flex justify-between text-[11px] text-muted-foreground"><span>30 days ago</span><span>today</span></div></div>
          </Section>
          {s.slo && (
            <Section title="Error budget, 30 days" description={`A ${s.slo.target}% target allows about ${Math.round(s.slo.budgetMinutes)} minutes of failed checks a month`}>
              <div className="grid grid-cols-3 gap-4 p-5 text-sm"><div><p className="text-2xl font-semibold tabular-nums">{s.slo.usedMinutes}</p><p className="text-xs text-muted-foreground">minutes used</p></div><div><p className="text-2xl font-semibold tabular-nums">{s.slo.remainingPct ?? "—"}{s.slo.remainingPct !== null && "%"}</p><p className="text-xs text-muted-foreground">budget left</p></div><div><p className="text-2xl font-semibold tabular-nums">{s.slo.burn24h ?? "—"}{s.slo.burn24h !== null && "%"}</p><p className="text-xs text-muted-foreground">burned in the last day</p></div></div>
            </Section>
          )}
          <Section title="Checks">
            <ul className="divide-y text-sm">{s.checks.map((c, i) => <li key={i} className="flex items-center gap-3 px-5 py-2.5">{c.ok === null ? <span className="size-4 rounded-full bg-muted" /> : c.ok ? <CheckCircle2 className="size-4 text-emerald-500" /> : <XCircle className="size-4 text-red-500" />}<span className="w-14 text-xs font-medium uppercase text-muted-foreground">{c.kind}</span><span className="w-48 truncate font-mono text-xs">{c.target}</span><span className="min-w-0 flex-1 text-muted-foreground">{c.detail}</span></li>)}</ul>
          </Section>
          {alerts.length > 0 && (
            <Section title="Alerts for this service">
              <ul className="divide-y text-sm">{alerts.map((a) => <li key={a.id}><Link href={`/alerts/${a.id}`} className="flex items-center gap-3 px-5 py-2.5 hover:bg-muted/40"><span className="min-w-0 flex-1">{a.title}</span><span className="text-xs text-muted-foreground">{rel(a.lastAt)}</span><ToneBadge tone={a.status === "closed" ? "muted" : SEV[a.severity].tone}>{a.status === "closed" ? "Closed" : SEV[a.severity].label}</ToneBadge></Link></li>)}</ul>
            </Section>
          )}
        </div>
        <aside className="space-y-4">
          <Section title={<span className="flex items-center gap-2"><BookOpen className="size-4" /> Runbook</span>}>
            {runbook ? (
              <div className="space-y-3 p-5">
                <p className="text-sm font-medium">{runbook.title}</p>
                <ol className="space-y-2">{runbook.steps.map((st, i) => <li key={i}><label className="flex cursor-pointer gap-2.5 text-sm"><input type="checkbox" className="mt-0.5 size-4 accent-[color:var(--primary)]" checked={done.includes(i)} onChange={(e) => setDone(e.target.checked ? [...done, i] : done.filter((x) => x !== i))} /><span className={cn(done.includes(i) && "text-muted-foreground line-through")}>{st}</span></label></li>)}</ol>
                {openAlert && <Button size="sm" className="w-full" disabled={restarted.isPending} onClick={() => restarted.mutate(openAlert.id)}><RefreshCw className={cn(restarted.isPending && "animate-spin")} /> I restarted it, check now</Button>}
                <p className="text-[11px] text-muted-foreground">Updated by {firstName(runbook.updatedBy)} {rel(runbook.updatedAt)}</p>
              </div>
            ) : <p className="p-5 text-sm text-muted-foreground">No runbook yet. <Link className="underline" href="/oncall#runbooks">Write one</Link>.</p>}
          </Section>
          <Section title="About">
            <dl className="space-y-2 p-5 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Owner</dt><dd><PersonName id={s.owner} name={nameOf(s.owner)} /></dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Importance</dt><dd>{s.criticality === "crown" ? "Crown jewel" : s.criticality === "high" ? "High" : "Medium"}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Address</dt><dd className="truncate font-mono text-xs">{s.url}</dd></div>
            </dl>
          </Section>
          {(deploys.length > 0 || maintenance.length > 0) && (
            <Section title={<span className="flex items-center gap-2"><Rocket className="size-4" /> Releases and maintenance</span>}>
              <ul className="divide-y text-sm">
                {maintenance.map((m) => <li key={m.id} className="px-5 py-2.5"><p className="font-medium">Maintenance {when(m.startsAt)}</p><p className="text-xs text-muted-foreground">{m.message}</p></li>)}
                {deploys.map((x) => <li key={x.id} className="px-5 py-2.5"><p className="font-mono text-xs">{x.version}</p><p className="text-xs text-muted-foreground">{x.note} · {firstName(x.actor)} {rel(x.at)}</p></li>)}
              </ul>
            </Section>
          )}
        </aside>
      </div>
      {editing && runAdmin && <ServiceDialog admin={runAdmin} service={s} onClose={() => setEditing(false)} />}
      {removing && runAdmin && <RemoveServiceDialog admin={runAdmin} service={s} onClose={() => setRemoving(false)} />}
    </div>
  )
}
