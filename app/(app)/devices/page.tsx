"use client"

/**
 * Devices used for YPF work. Staff register and check their own devices from
 * their own app (Settings → Security → My devices); the technical team sees the list
 * here, reminds people, and signs a lost device out of every YPF app.
 */
import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { AlertTriangle, BellRing, CheckCircle2, KeyRound, Laptop, MapPinOff, Smartphone, Tablet } from "lucide-react"
import { toast } from "sonner"
import { EmptyState, ErrorState, LoadingRows, PageHeader, ToneBadge } from "@/components/common"
import { Field } from "@/components/kit/detail"
import { rel } from "@/components/pulse/bits"
import { useStepUp } from "@/components/step-up"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { pulse } from "@/lib/data"
import { errorMessage, isStepUpError } from "@/lib/api-error"
import { nameOf } from "@/lib/mock/seed"
import { P } from "@/lib/permissions"
import type { Device } from "@/lib/pulse/types"
import { useSession } from "@/lib/session"
import { cn } from "@/lib/utils"
import { PersonName } from "@/components/person-avatar"

const ICON = { laptop: Laptop, phone: Smartphone, tablet: Tablet }
const stateOf = (d: Device) => (d.lostAt ? "lost" : !d.check ? "unchecked" : Date.parse(d.check.expiresAt) < Date.now() ? "expired" : d.check.passed ? "ok" : "failing")
const LABEL = { ok: { t: "Passing", tone: "good" }, failing: { t: "Needs a fix", tone: "warn" }, expired: { t: "Check overdue", tone: "warn" }, unchecked: { t: "Never checked", tone: "muted" }, lost: { t: "Lost · signed out", tone: "bad" } } as const

export default function DevicesPage() {
  const qc = useQueryClient()
  const { can } = useSession()
  const q = useQuery({ queryKey: ["devices"], queryFn: () => pulse.devices() })
  const [lost, setLost] = useState<Device | null>(null)
  const remind = useMutation({ mutationFn: (id: string) => pulse.remindDevice(id), onSuccess: () => toast.success("Reminder sent"), onError: (e) => toast.error(errorMessage(e)) })
  if (q.error) return <ErrorState error={q.error} />
  if (!q.data) return <LoadingRows rows={6} />
  const active = q.data.filter((d) => !d.lostAt)
  const passing = active.filter((d) => stateOf(d) === "ok").length
  return (
    <>
      <PageHeader title="Devices" description="Laptops, phones and tablets used for YPF work. Staff register and check their own from Settings → Security → My devices in their app; a check lasts 90 days." />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Passing" value={active.length ? `${Math.round((passing / active.length) * 100)}%` : "—"} hint={`${passing} of ${active.length} devices`} />
        <Stat label="Need a fix" value={active.filter((d) => stateOf(d) === "failing").length} />
        <Stat label="Check overdue or never done" value={active.filter((d) => ["expired", "unchecked"].includes(stateOf(d))).length} />
        <Stat label="Reported lost" value={q.data.length - active.length} />
      </div>
      {q.data.length === 0 ? <EmptyState icon={Laptop} title="No devices registered yet" description="Staff add the laptops and phones they use for YPF work from their own account, and run the quick security check there." /> : <ul className="divide-y overflow-hidden rounded-2xl border bg-card">{q.data.map((d) => { const st = stateOf(d); const I = ICON[d.kind]; return (
        <li key={d.id} className={cn("flex flex-wrap items-center gap-3 px-5 py-3 text-sm", st === "lost" && "opacity-70")}>
          <I className="size-5 text-muted-foreground" />
          <span className="min-w-0 flex-1"><span className="block font-medium">{d.name}</span><span className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground"><PersonName id={d.owner} name={nameOf(d.owner)} /> · {d.os} {d.osVersion} · {d.ownership === "ypf" ? "YPF-owned" : "personal"} · uses {d.apps.join(", ")} · seen {rel(d.lastSeen)}</span>{d.check?.failed.length ? <span className="flex items-center gap-1 text-xs text-amber-700 dark:text-amber-300"><AlertTriangle className="size-3" /> {d.check.failed.join("; ")}</span> : null}</span>
          <ToneBadge tone={LABEL[st].tone}>{st === "ok" ? <><CheckCircle2 className="size-3" /> {LABEL[st].t}</> : LABEL[st].t}</ToneBadge>
          {st !== "lost" && st !== "ok" && <Button size="sm" variant="ghost" onClick={() => remind.mutate(d.id)}><BellRing /> Remind</Button>}
          {st !== "lost" && can(P.DEVICES) && <Button size="sm" variant="outline" onClick={() => setLost(d)}><MapPinOff /> Lost</Button>}
        </li>
      ) })}</ul>}
      {lost && <Lost d={lost} onClose={() => setLost(null)} onDone={() => { void qc.invalidateQueries({ queryKey: ["devices"] }); void qc.invalidateQueries({ queryKey: ["actions"] }) }} />}
    </>
  )
}

const Stat = ({ label, value, hint }: { label: string; value: string | number; hint?: string }) => <div className="surface p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="text-2xl font-semibold tabular-nums">{value}</p>{hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}</div>

function Lost({ d, onClose, onDone }: { d: Device; onClose: () => void; onDone: () => void }) {
  const withStepUp = useStepUp()
  const [reason, setReason] = useState("")
  const go = useMutation({ mutationFn: () => withStepUp(() => pulse.markLost(d.id, reason), "Sign a lost device out everywhere"), onSuccess: () => { toast.success(`${d.name} signed out of ${d.apps.join(", ")}`); onDone(); onClose() }, onError: (e) => { if (!isStepUpError(e)) toast.error(errorMessage(e)) } })
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>{d.name} is lost?</DialogTitle><DialogDescription>Every YPF app ({d.apps.join(", ")}) signs this device out straight away. {nameOf(d.owner)} signs in again on a trusted device. Needs your PIN.</DialogDescription></DialogHeader>
        <Field label="What happened" htmlFor="lo-r"><Input id="lo-r" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Phone stolen on the way home" /></Field>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="destructive" disabled={go.isPending} onClick={() => go.mutate()}><KeyRound /> Sign out everywhere</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
