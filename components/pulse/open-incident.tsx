"use client"

/** The "open an incident" form. Used from the incidents page and from an alert (with the alert linked). */
import { useState } from "react"
import { useRouter } from "next/navigation"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { Field } from "@/components/kit/detail"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { errorMessage } from "@/lib/api-error"
import { pulse } from "@/lib/data"
import type { IncidentCategory, IncidentSeverity, OpenIncidentInput } from "@/lib/pulse/respond-types"
import { useSession } from "@/lib/session"

const NONE = "none"

export function OpenIncidentDialog({ onClose, preset }: { onClose: () => void; preset?: Partial<OpenIncidentInput> & { suggestPlaybook?: string } }) {
  const router = useRouter()
  const qc = useQueryClient()
  const { me } = useSession()
  const team = useQuery({ queryKey: ["team"], queryFn: () => pulse.team() })
  const pbs = useQuery({ queryKey: ["playbooks"], queryFn: () => pulse.playbooks() })
  const [title, setTitle] = useState(preset?.title ?? "")
  const [summary, setSummary] = useState(preset?.summary ?? "")
  const [severity, setSeverity] = useState<IncidentSeverity>(preset?.severity ?? "sev2")
  const [category, setCategory] = useState<IncidentCategory>(preset?.category ?? "security")
  const [commander, setCommander] = useState(me?.constituentId ?? NONE)
  const [services, setServices] = useState((preset?.services ?? []).join(", "))
  const [playbook, setPlaybook] = useState(preset?.playbook ?? preset?.suggestPlaybook ?? NONE)
  const [personal, setPersonal] = useState(preset?.personalData ?? false)
  const go = useMutation({
    mutationFn: () => pulse.openIncident({ title, summary, severity, category, commanderId: commander === NONE ? null : commander, services: services.split(",").map((s) => s.trim()).filter(Boolean), personalData: personal, playbook: playbook === NONE ? null : playbook, links: preset?.links }),
    onSuccess: (r) => { void qc.invalidateQueries({ queryKey: ["incidents"] }); void qc.invalidateQueries({ queryKey: ["tasks"] }); toast.success("Incident opened"); onClose(); router.push(`/incidents/${r.id}`) },
    onError: (e) => toast.error(errorMessage(e)),
  })
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader><DialogTitle>Open an incident</DialogTitle><DialogDescription>For a serious problem that needs one person in charge and a record. Sev 1 is opened by the lead or the on-call responder.</DialogDescription></DialogHeader>
        <div className="space-y-3">
          <Field label="What is happening" htmlFor="oi-t"><Input id="oi-t" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. People can't sign in" autoFocus /></Field>
          <Field label="Details (optional)" htmlFor="oi-s"><Textarea id="oi-s" rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="What you know so far. Plain words." /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="How serious" htmlFor="oi-sev"><Select value={severity} onValueChange={(v) => setSeverity(v as IncidentSeverity)}><SelectTrigger id="oi-sev"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="sev1">Sev 1: money, personal data or everyone</SelectItem><SelectItem value="sev2">Sev 2: one app or group</SelectItem><SelectItem value="sev3">Sev 3: contained, minor</SelectItem></SelectContent></Select></Field>
            <Field label="Kind" htmlFor="oi-cat"><Select value={category} onValueChange={(v) => setCategory(v as IncidentCategory)}><SelectTrigger id="oi-cat"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="security">Attack or security</SelectItem><SelectItem value="outage">Outage</SelectItem><SelectItem value="data">Data problem</SelectItem><SelectItem value="other">Other</SelectItem></SelectContent></Select></Field>
          </div>
          <Field label="Who is in charge" htmlFor="oi-c"><Select value={commander} onValueChange={setCommander}><SelectTrigger id="oi-c"><SelectValue /></SelectTrigger><SelectContent>{team.data?.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}{m.id === me?.constituentId ? " (you)" : ""}</SelectItem>)}</SelectContent></Select></Field>
          <Field label="Services affected (comma separated)" htmlFor="oi-v"><Input id="oi-v" value={services} onChange={(e) => setServices(e.target.value)} placeholder="UMS, People" /></Field>
          <Field label="Start from a playbook (optional)" htmlFor="oi-p"><Select value={playbook} onValueChange={setPlaybook}><SelectTrigger id="oi-p"><SelectValue /></SelectTrigger><SelectContent><SelectItem value={NONE}>No playbook</SelectItem>{pbs.data?.map((p) => <SelectItem key={p.key} value={p.key}>{p.title}</SelectItem>)}</SelectContent></Select></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[color:var(--primary)]" checked={personal} onChange={(e) => setPersonal(e.target.checked)} /> Personal data may have been exposed</label>
          {preset?.links?.length ? <p className="text-xs text-muted-foreground">Linked: {preset.links.map((l) => l.label).join(", ")}</p> : null}
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={go.isPending} onClick={() => go.mutate()}>Open incident</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
