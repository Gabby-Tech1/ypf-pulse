"use client"

/** Status board: every app and service, up, slow or down, with planned maintenance. */
import { Suspense, useEffect, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { CalendarClock, Plus, Server, Trash2, Wrench } from "lucide-react"
import { toast } from "sonner"
import { EmptyState, ErrorState, LoadingRows, PageHeader, ToneBadge } from "@/components/common"
import { ServiceDialog } from "@/components/pulse/service-form"
import { Field } from "@/components/kit/detail"
import { avgUptime, minuteLabel, msFormat, rel, Section, Spark, StateDot, STATE, UptimeBars, when } from "@/components/pulse/bits"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { pulse, runAdmin } from "@/lib/data"
import { errorMessage } from "@/lib/api-error"
import { firstName } from "@/lib/mock/seed"
import { P } from "@/lib/permissions"
import { useSession } from "@/lib/session"
import { cn } from "@/lib/utils"

export default function Page() { return <Suspense><StatusBoard /></Suspense> }

function StatusBoard() {
  const sp = useSearchParams()
  const qc = useQueryClient()
  const { can } = useSession()
  const q = useQuery({ queryKey: ["services"], queryFn: () => pulse.services(), refetchInterval: 30_000 })
  const [planning, setPlanning] = useState(false)
  const [registering, setRegistering] = useState(false)
  useEffect(() => { if (sp.get("maintenance")) setPlanning(true) }, [sp])
  const remove = useMutation({ mutationFn: (id: string) => pulse.removeMaintenance(id), onSuccess: () => { toast.success("Maintenance cancelled"); void qc.invalidateQueries({ queryKey: ["services"] }) } })
  if (q.error) return <ErrorState error={q.error} />
  if (!q.data) return <LoadingRows rows={8} />
  const { services, maintenance } = q.data
  const order = { down: 0, degraded: 1, unknown: 2, maintenance: 3, up: 4 }
  const sorted = [...services].sort((a, b) => order[a.state] - order[b.state])
  const avg30 = (s: (typeof services)[number]) => s.uptime?.d30 ?? avgUptime(s.days)
  return (
    <>
      <PageHeader title="Status board" description="Every YPF app and service, checked every minute. Down means two failed checks in a row; slow means above its speed target for 5 minutes." actions={can(P.HEALTH_MANAGE) && <div className="flex flex-wrap gap-2">{runAdmin && <Button variant="outline" onClick={() => setRegistering(true)}><Plus /> Register a service</Button>}<Button onClick={() => setPlanning(true)}><Wrench /> Plan maintenance</Button></div>} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(["up", "degraded", "down", "maintenance"] as const).map((st) => <div key={st} className="surface flex items-center gap-3 p-4"><StateDot state={st} pulse={false} className="size-3" /><div><p className="text-2xl font-semibold tabular-nums">{services.filter((s) => s.state === st).length}</p><p className="text-xs text-muted-foreground">{STATE[st].label}</p></div></div>)}
      </div>
      {maintenance.length > 0 && (
        <Section title={<span className="flex items-center gap-2"><CalendarClock className="size-4" /> Planned maintenance</span>} description="Alerts are silenced and a banner shows in the app during these windows">
          <ul className="divide-y text-sm">{maintenance.map((m) => <li key={m.id} className="flex flex-wrap items-center gap-3 px-5 py-3"><span className="font-medium">{services.find((s) => s.id === m.serviceId)?.name}</span><span className="text-muted-foreground">{when(m.startsAt)} – {new Date(m.endsAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</span><span className="min-w-0 flex-1 truncate text-muted-foreground">“{m.message}”</span><span className="text-xs text-muted-foreground">by {firstName(m.by)}</span>{can(P.HEALTH_MANAGE) && <Button size="icon" variant="ghost" className="size-8" aria-label="Cancel maintenance" onClick={() => remove.mutate(m.id)}><Trash2 /></Button>}</li>)}</ul>
        </Section>
      )}
      {services.length === 0 ? <EmptyState icon={Server} title="No services registered yet" description="Register the apps and APIs YPF runs, and Pulse will check each one every minute." action={can(P.HEALTH_MANAGE) && runAdmin ? <Button onClick={() => setRegistering(true)}><Plus /> Register a service</Button> : undefined} /> : (
      <div className="surface overflow-x-auto">
        <table className="w-full min-w-[820px] text-sm">
          <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="px-5 py-2.5 font-medium">Service</th><th className="font-medium">State</th><th className="w-40 font-medium">Last hour</th><th className="font-medium">Now</th><th className="w-48 font-medium">30 days</th><th className="pr-5 text-right font-medium">Uptime</th></tr></thead>
          <tbody className="divide-y">{sorted.map((s) => (
            <tr key={s.id} className={cn("hover:bg-muted/40", s.state === "down" && "bg-red-500/5")}>
              <td className="px-5 py-3"><Link href={`/services/${s.id}`} className="flex items-center gap-2.5"><StateDot state={s.state} /><span><span className="block font-medium hover:underline">{s.name}</span><span className="text-xs text-muted-foreground">{s.app} · {s.kind}</span></span></Link></td>
              <td><ToneBadge tone={STATE[s.state].tone}>{STATE[s.state].label}</ToneBadge><span className="block pt-0.5 text-[11px] text-muted-foreground">{rel(s.since)}</span></td>
              <td className="pr-4">{s.state === "unknown" ? <span className="text-xs text-muted-foreground">Not checked yet</span> : <Spark values={s.latency} tone={s.state === "degraded" ? "#f59e0b" : undefined} label={minuteLabel(s.latency.length)} format={msFormat} name={`${s.name} response time, last hour`} />}</td>
              <td className="tabular-nums">{s.state === "down" ? <span className="font-medium text-red-600">no answer</span> : <span className={cn(s.latencyMs > s.p95TargetMs && "font-medium text-amber-700 dark:text-amber-300")}>{s.latencyMs.toLocaleString()} ms</span>}<span className="block text-[11px] text-muted-foreground">target {s.p95TargetMs.toLocaleString()} ms</span></td>
              <td className="pr-4"><UptimeBars days={s.days} target={s.uptimeTarget} /></td>
              <td className="pr-5 text-right tabular-nums">{avg30(s) === null ? "—" : `${avg30(s)!.toFixed(2)}%`}<span className="block text-[11px] text-muted-foreground">target {s.uptimeTarget}%</span></td>
            </tr>
          ))}</tbody>
        </table>
      </div>)}
      {registering && runAdmin && <ServiceDialog admin={runAdmin} onClose={() => setRegistering(false)} />}
      <PlanMaintenance open={planning} onOpenChange={setPlanning} services={services} />
    </>
  )
}

function PlanMaintenance({ open, onOpenChange, services }: { open: boolean; onOpenChange: (v: boolean) => void; services: { id: string; name: string }[] }) {
  const qc = useQueryClient()
  const tomorrow = () => { const d = new Date(Date.now() + 86_400_000); d.setHours(22, 0, 0, 0); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16) }
  const [serviceId, setServiceId] = useState(services[0]?.id ?? "")
  const [start, setStart] = useState(tomorrow)
  const [hours, setHours] = useState("1")
  const [message, setMessage] = useState("")
  const go = useMutation({
    mutationFn: () => { const s = new Date(start); return pulse.addMaintenance({ serviceId, startsAt: s.toISOString(), endsAt: new Date(s.getTime() + Number(hours) * 3_600_000).toISOString(), message }) },
    onSuccess: () => { toast.success("Maintenance planned. Alerts will be quiet and a banner will show."); void qc.invalidateQueries({ queryKey: ["services"] }); onOpenChange(false); setMessage("") },
    onError: (e) => toast.error(errorMessage(e)),
  })
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Plan maintenance</DialogTitle><DialogDescription>Pulse won&apos;t alert during the window, and staff see a banner in the app.</DialogDescription></DialogHeader>
        <div className="space-y-3">
          <Field label="Service" htmlFor="pm-s"><Select value={serviceId} onValueChange={setServiceId}><SelectTrigger id="pm-s" className="w-full"><SelectValue /></SelectTrigger><SelectContent>{services.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent></Select></Field>
          <div className="grid grid-cols-[1fr_110px] gap-3"><Field label="Starts" htmlFor="pm-t"><Input id="pm-t" type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} /></Field><Field label="Hours" htmlFor="pm-h"><Input id="pm-h" type="number" min={0.25} step={0.25} value={hours} onChange={(e) => setHours(e.target.value)} /></Field></div>
          <Field label="What staff will see" htmlFor="pm-m"><Textarea id="pm-m" rows={2} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="e.g. Studio will be unavailable for about an hour for an upgrade." /></Field>
        </div>
        <DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button disabled={go.isPending} onClick={() => go.mutate()}>Plan it</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
