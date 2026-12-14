"use client"

/** Jobs & backups: scheduled jobs check in, queues stay short, backups are fresh and restorable, and the books add up. */
import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { AlertTriangle, CheckCircle2, DatabaseBackup, KeyRound, Lightbulb, Play, Plus, RotateCcw, ShieldCheck, SlidersHorizontal, Terminal } from "lucide-react"
import { toast } from "sonner"
import { ErrorState, LoadingRows, PageHeader, ToneBadge } from "@/components/common"
import { Field } from "@/components/kit/detail"
import { rel, Section, when } from "@/components/pulse/bits"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { BackupThresholdDialog, CheckinDialog, ExampleDialog, RotateDialog } from "@/components/pulse/job-dialogs"
import { pulse, runAdmin } from "@/lib/data"
import type { BackupRhythm } from "@/lib/api/pulse/runAdmin"
import { ageText } from "@/lib/pulse/snippets"
import { errorMessage } from "@/lib/api-error"
import { firstName, nameOf } from "@/lib/mock/seed"
import { P } from "@/lib/permissions"
import { useSession } from "@/lib/session"
import { cn } from "@/lib/utils"
import { PersonName } from "@/components/person-avatar"

const age = (sec: number) => (sec < 60 ? `${sec} s` : sec < 3600 ? `${Math.round(sec / 60)} min` : `${Math.round(sec / 3600)} h`)

export default function JobsPage() {
  const qc = useQueryClient()
  const { can } = useSession()
  const q = useQuery({ queryKey: ["jobs"], queryFn: () => pulse.jobs(), refetchInterval: 30_000 })
  const [drill, setDrill] = useState(false)
  const [adding, setAdding] = useState(false)
  const [threshold, setThreshold] = useState(false)
  const [rotate, setRotate] = useState<{ key: string; name: string } | null>(null)
  const [example, setExample] = useState<{ key: string; name: string } | null>(null)
  const refresh = () => { void qc.invalidateQueries({ queryKey: ["jobs"] }); void qc.invalidateQueries({ queryKey: ["overview"] }); void qc.invalidateQueries({ queryKey: ["alerts"] }); void qc.invalidateQueries({ queryKey: ["tasks"] }) }
  const run = useMutation({ mutationFn: (key: string) => pulse.runHeartbeat(key), onSuccess: (h) => { toast.success(`${h.name} ran and checked in`); refresh() }, onError: (e) => toast.error(errorMessage(e)) })
  const retry = useMutation({ mutationFn: (id: string) => pulse.retryJob(id), onSuccess: () => { toast.success("Queued again"); refresh() }, onError: (e) => toast.error(errorMessage(e)) })
  if (q.error) return <ErrorState error={q.error} />
  if (!q.data) return <LoadingRows rows={8} />
  const { heartbeats, queues, failed, drills, integrity } = q.data
  const backups = heartbeats.filter((h) => h.kind === "backup")
  const jobs = heartbeats.filter((h) => h.kind === "job")
  const history = (q.data as { integrityHistory?: typeof integrity }).integrityHistory ?? []
  const rhythm = (q.data as { backupRhythm?: BackupRhythm }).backupRhythm
  const lastDrill = drills[0]
  const drillDays = lastDrill ? Math.floor((Date.now() - Date.parse(lastDrill.at)) / 86_400_000) : null
  const row = (h: (typeof heartbeats)[number]) => (
    <li key={h.id} className={cn("flex flex-wrap items-center gap-3 px-5 py-3 text-sm", h.state === "late" && "bg-red-500/5")}>
      {h.state === "ok" ? <CheckCircle2 className="size-4 text-emerald-500" /> : <AlertTriangle className="size-4 text-red-500" />}
      <span className="min-w-0 flex-1"><span className="block font-medium">{h.name}</span><span className="text-xs text-muted-foreground">{h.schedule} · owner <PersonName id={h.owner} name={firstName(h.owner)} />{Object.entries(h.data).map(([k, v]) => ` · ${k}: ${v}`).join("")}</span></span>
      <span className={cn("text-xs", h.state === "late" ? "font-medium text-red-600" : "text-muted-foreground")}>{!h.lastAt ? (h.state === "late" ? "Has never reported" : "Not run yet") : h.state === "late" ? `Missed · last ran ${rel(h.lastAt)}` : `Ran ${rel(h.lastAt)}`}</span>
      {h.state === "late" && (h.runnable ?? h.source === undefined) && <Button size="sm" variant="outline" disabled={run.isPending} onClick={() => run.mutate(h.key)}><Play /> Run now</Button>}
      {h.source === "checkin" && runAdmin && <>
        <Button size="sm" variant="ghost" onClick={() => setExample({ key: h.key, name: h.name })}><Terminal /> Example</Button>
        {can(P.HEALTH_MANAGE) && <Button size="sm" variant="ghost" onClick={() => setRotate({ key: h.key, name: h.name })}><KeyRound /> New secret</Button>}
      </>}
    </li>
  )
  return (
    <>
      <PageHeader title="Jobs & backups" description="Important jobs check in with Pulse when they finish. If one doesn't by its deadline, you're told the same night." actions={runAdmin && can(P.HEALTH_MANAGE) && <Button onClick={() => setAdding(true)}><Plus /> Add a check-in job</Button>} />
      {rhythm?.recommendation && <div className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm"><Lightbulb className="mt-0.5 size-5 shrink-0 text-amber-600" /><div><p className="font-semibold">{rhythm.recommendation.title}</p><p className="mt-0.5 text-muted-foreground">{rhythm.recommendation.body}</p></div></div>}
      <div className="grid gap-4 lg:grid-cols-3">
        <Section title={<span className="flex items-center gap-2"><DatabaseBackup className="size-4" /> Backups</span>} className="lg:col-span-2" description={rhythm ? `Backups run ${rhythm.schedule.toLowerCase()}. Pulse alerts when the latest one is older than ${ageText(rhythm.maxAgeMin)}${rhythm.overridden ? " (set by hand)" : ""}.` : "Alert if the database backup is older than 26 hours"} actions={rhythm && runAdmin && can(P.HEALTH_MANAGE) && <Button size="sm" variant="outline" onClick={() => setThreshold(true)}><SlidersHorizontal /> Alert time</Button>}>
          <ul className="divide-y">{backups.map(row)}</ul>
        </Section>
        <Section title="Restore tests" description="A backup that's never been restored isn't trusted" actions={can(P.HEALTH_MANAGE) && <Button size="sm" variant="outline" onClick={() => setDrill(true)}><RotateCcw /> Record a test</Button>}>
          <div className="space-y-2 p-5 text-sm">
            {lastDrill ? <>
              <ToneBadge tone={drillDays! > 90 ? "warn" : "good"}>{drillDays! > 90 ? `Overdue: last test ${drillDays} days ago` : `Last test ${drillDays} days ago`}</ToneBadge>
              <p>{lastDrill.ok ? "Passed" : "Failed"} in {lastDrill.minutes} min, by {nameOf(lastDrill.by)}</p>
              <p className="text-xs text-muted-foreground">{lastDrill.note}</p>
            </> : <p className="text-muted-foreground">No restore test recorded yet.</p>}
            <p className="text-[11px] text-muted-foreground">Aim for one every 90 days.</p>
          </div>
        </Section>
      </div>
      <Section title="Scheduled jobs">{jobs.length === 0 ? <p className="p-5 text-sm text-muted-foreground">No scheduled jobs are being watched yet.{runAdmin && can(P.HEALTH_MANAGE) ? " Add a check-in job for anything that runs outside YPF's servers." : ""}</p> : <ul className="divide-y">{jobs.map(row)}</ul>}</Section>
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Queues" description="Background work waiting to run">
          <table className="w-full text-sm"><thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="px-5 py-2 font-medium">Queue</th><th className="text-right font-medium">Waiting</th><th className="text-right font-medium">Running</th><th className="text-right font-medium">Failed</th><th className="pr-5 text-right font-medium">Oldest</th></tr></thead>
            <tbody className="divide-y">{queues.map((x) => <tr key={x.name} className={cn(x.oldestSec > 600 && "bg-amber-500/5")}><td className="px-5 py-2"><span className="font-mono text-xs">{x.name}</span><span className="block text-[11px] text-muted-foreground">{x.module}</span></td><td className="text-right tabular-nums">{x.waiting}</td><td className="text-right tabular-nums">{x.active}</td><td className={cn("text-right tabular-nums", x.failed && "text-red-600")}>{x.failed}</td><td className={cn("pr-5 text-right tabular-nums", x.oldestSec > 600 && "font-medium text-amber-700 dark:text-amber-300")}>{age(x.oldestSec)}</td></tr>)}</tbody></table>
        </Section>
        <Section title="Failed jobs" description="Retry only jobs marked safe (they won't send anything twice)">
          {failed.length === 0 ? <p className="p-5 text-sm text-muted-foreground">No failed jobs.</p> : <ul className="divide-y">{failed.map((j) => (
            <li key={j.id} className="flex items-start gap-3 px-5 py-3 text-sm">
              <span className="min-w-0 flex-1"><span className="block font-medium">{j.name}</span><span className="block font-mono text-xs text-red-600">{j.error}</span><span className="text-[11px] text-muted-foreground">{j.queue} · {j.attempts} attempts · {rel(j.at)}</span></span>
              {j.safeRetry ? <Button size="sm" variant="outline" disabled={retry.isPending} onClick={() => retry.mutate(j.id)}><RotateCcw /> Retry</Button> : <ToneBadge tone="muted" dot={false}>Fix first</ToneBadge>}
            </li>
          ))}</ul>}
        </Section>
      </div>
      <Section title={<span className="flex items-center gap-2"><ShieldCheck className="size-4" /> Integrity checks</span>} description="Every night: the audit log is unbroken and the books add up">
        {history.length > 0 && <details className="border-b px-5 py-2 text-xs text-muted-foreground"><summary className="cursor-pointer">History ({history.length} runs)</summary><ul className="mt-2 space-y-1">{history.map((c) => <li key={c.id}>{c.ok ? "OK" : "FAILED"} · {c.name} · {when(c.at)} · {c.detail}</li>)}</ul></details>}
        <ul className="divide-y">{integrity.map((c) => <li key={c.id} className="flex items-center gap-3 px-5 py-2.5 text-sm">{c.ok ? <CheckCircle2 className="size-4 text-emerald-500" /> : <AlertTriangle className="size-4 text-red-500" />}<span className="w-56 font-medium">{c.name}</span><span className="min-w-0 flex-1 text-muted-foreground">{c.detail}</span><span className="text-xs text-muted-foreground">{when(c.at)}</span></li>)}</ul>
      </Section>
      {adding && runAdmin && <CheckinDialog admin={runAdmin} onClose={() => setAdding(false)} />}
      {rotate && runAdmin && <RotateDialog admin={runAdmin} job={rotate} onClose={() => setRotate(null)} />}
      {example && <ExampleDialog job={example} onClose={() => setExample(null)} />}
      {threshold && rhythm && runAdmin && <BackupThresholdDialog admin={runAdmin} rhythm={rhythm} onClose={() => setThreshold(false)} />}
      {drill && <Drill onClose={() => setDrill(false)} onDone={refresh} />}
    </>
  )
}

function Drill({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [minutes, setMinutes] = useState("")
  const [ok, setOk] = useState(true)
  const [note, setNote] = useState("")
  const go = useMutation({ mutationFn: () => pulse.recordDrill(Number(minutes), ok, note), onSuccess: () => { toast.success("Restore test recorded"); onDone(); onClose() }, onError: (e) => toast.error(errorMessage(e)) })
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader><DialogTitle>Record a restore test</DialogTitle><DialogDescription>Restore the latest backup to a spare server (never over production) and check it.</DialogDescription></DialogHeader>
        <div className="space-y-3">
          <Field label="How long it took (minutes)" htmlFor="dr-m"><Input id="dr-m" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value.replace(/\D/g, ""))} /></Field>
          <label className="flex items-center justify-between rounded-lg border p-3 text-sm">It worked (data matched)<Switch checked={ok} onCheckedChange={setOk} /></label>
          <Field label="Notes" htmlFor="dr-n"><Input id="dr-n" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Row counts matched for all modules" /></Field>
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={go.isPending} onClick={() => go.mutate()}>Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
