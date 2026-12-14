"use client"

/** Register, edit and remove a service (API mode): its address, how it is checked, and who owns it. */
import { useState } from "react"
import { useRouter } from "next/navigation"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { Field } from "@/components/kit/detail"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { pulse } from "@/lib/data"
import { errorMessage } from "@/lib/api-error"
import type { CheckForm, CheckKind, RunAdmin, ServiceForm } from "@/lib/api/pulse/runAdmin"
import type { Service } from "@/lib/pulse/types"
import { P } from "@/lib/permissions"
import { useSession } from "@/lib/session"

const APPS: ServiceForm["app"][] = ["UMS", "Website", "Finance", "People", "Studio", "Pulse", "Platform"]
const KINDS: [ServiceForm["kind"], string][] = [["web", "Website"], ["api", "API"], ["database", "Database"], ["cache", "Cache"], ["worker", "Background worker"], ["status", "Status page"]]
const CHECKS: [CheckKind, string, string][] = [["http", "Web page answers", "Fetches a path and checks the answer."], ["deep", "Health check (with token)", "Calls the app's own health route with the health token."], ["tls", "Certificate", "Warns before the certificate expires."], ["db", "Database", "Can the app reach its database."], ["redis", "Cache", "Can the app reach its cache."], ["queue", "Job queue", "Is the job queue running."]]
const needsPath = (k: CheckKind) => k === "http" || k === "deep"

const blank = (): ServiceForm => ({ name: "", app: "Platform", kind: "web", url: "", internal: false, owner: null, criticality: "medium", p95TargetMs: 1500, uptimeTarget: 99.5, showPublic: true, enabled: true, checks: [{ kind: "http", target: "/", expectStatus: null, expectText: null, useHealthToken: false, primary: true }] })
const fromService = (s: Service): ServiceForm => ({
  name: s.name, app: s.app, kind: s.kind, url: s.url === "internal" ? "" : s.url, internal: !!s.internal, owner: s.owner || null, criticality: s.criticality, p95TargetMs: s.p95TargetMs, uptimeTarget: s.uptimeTarget, showPublic: s.showPublic ?? true, enabled: s.enabled ?? true,
  checks: s.checks.map((c) => ({ kind: c.kind as CheckKind, target: c.target, expectStatus: c.expectStatus ?? null, expectText: c.expectText ?? null, useHealthToken: !!c.useHealthToken, primary: !!c.primary })),
})

export function ServiceDialog({ admin, service, onClose }: { admin: RunAdmin; service?: Service; onClose: () => void }) {
  const qc = useQueryClient()
  const router = useRouter()
  const { can } = useSession()
  const leadish = can(P.ALERTS) || can(P.FINDINGS_ALL) // lead or analyst: may register internal addresses and hand a service to someone else
  const [f, setF] = useState<ServiceForm>(() => (service ? fromService(service) : blank()))
  const team = useQuery({ queryKey: ["run-team"], queryFn: () => pulse.runTeam() })
  const set = <K extends keyof ServiceForm>(k: K, v: ServiceForm[K]) => setF((p) => ({ ...p, [k]: v }))
  const setCheck = (i: number, patch: Partial<CheckForm>) => setF((p) => ({ ...p, checks: p.checks.map((c, j) => (j === i ? { ...c, ...patch } : patch.primary && c.primary ? { ...c, primary: false } : c)) }))
  const go = useMutation({
    mutationFn: () => {
      const body = { ...f, url: f.url?.trim() || null, checks: f.checks.map((c) => ({ ...c, target: needsPath(c.kind) ? c.target.trim() || "/" : "", expectText: c.expectText?.trim() || null })) }
      return service ? admin.updateService(service.id, body).then(() => ({ id: service.id })) : admin.registerService(body)
    },
    onSuccess: (r) => { toast.success(service ? "Service updated" : "Service registered. Pulse checks it every minute."); void qc.invalidateQueries({ queryKey: ["services"] }); void qc.invalidateQueries({ queryKey: ["service"] }); void qc.invalidateQueries({ queryKey: ["overview"] }); onClose(); if (!service) router.push(`/services/${r.id}`) },
    onError: (e) => toast.error(errorMessage(e)),
  })
  const valid = f.name.trim().length >= 2 && (f.checks.every((c) => !["http", "deep", "tls"].includes(c.kind)) || !!f.url?.trim())
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>{service ? `Edit ${service.name}` : "Register a service"}</DialogTitle><DialogDescription>Pulse checks it every minute from the address and checks below. Only addresses YPF owns belong here.</DialogDescription></DialogHeader>
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Name" htmlFor="sv-n"><Input id="sv-n" value={f.name} onChange={(e) => set("name", e.target.value)} maxLength={80} placeholder="e.g. Studio API" autoFocus /></Field>
            <Field label="Belongs to" htmlFor="sv-a"><Select value={f.app} onValueChange={(v) => set("app", v as ServiceForm["app"])}><SelectTrigger id="sv-a" className="w-full"><SelectValue /></SelectTrigger><SelectContent>{APPS.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}</SelectContent></Select></Field>
            <Field label="Kind" htmlFor="sv-k"><Select value={f.kind} onValueChange={(v) => set("kind", v as ServiceForm["kind"])}><SelectTrigger id="sv-k" className="w-full"><SelectValue /></SelectTrigger><SelectContent>{KINDS.map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent></Select></Field>
            <Field label="Importance" htmlFor="sv-c"><Select value={f.criticality} onValueChange={(v) => set("criticality", v as ServiceForm["criticality"])}><SelectTrigger id="sv-c" className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="crown">Crown jewel</SelectItem><SelectItem value="high">High</SelectItem><SelectItem value="medium">Medium</SelectItem></SelectContent></Select></Field>
          </div>
          <Field label="Web address" htmlFor="sv-u" hint="Starts with https://. Leave empty for a service with no web address (a database or worker)."><Input id="sv-u" value={f.url ?? ""} onChange={(e) => set("url", e.target.value)} placeholder="https://studio.ypfafrica.org" inputMode="url" /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Speed target (ms)" htmlFor="sv-p"><Input id="sv-p" inputMode="numeric" value={f.p95TargetMs} onChange={(e) => set("p95TargetMs", Number(e.target.value.replace(/\D/g, "")) || 0)} /></Field>
            <Field label="Uptime target (%)" htmlFor="sv-t"><Input id="sv-t" inputMode="decimal" value={f.uptimeTarget} onChange={(e) => set("uptimeTarget", Number(e.target.value.replace(/[^\d.]/g, "")) || 0)} /></Field>
          </div>
          {leadish && (
            <Field label="Owner" htmlFor="sv-o" hint="Who is told first. Engineers own the services they register."><Select value={f.owner ?? "none"} onValueChange={(v) => set("owner", v === "none" ? null : v)}><SelectTrigger id="sv-o" className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">Me</SelectItem>{(team.data ?? []).map((u) => <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>)}</SelectContent></Select></Field>
          )}
          <div className="space-y-2">
            <div className="flex items-center justify-between"><p className="text-sm font-medium">Checks</p><Button type="button" size="sm" variant="outline" disabled={f.checks.length >= 8} onClick={() => set("checks", [...f.checks, { kind: "http", target: "/", expectStatus: null, expectText: null, useHealthToken: false, primary: !f.checks.some((c) => c.primary) }])}><Plus /> Add a check</Button></div>
            {f.checks.length === 0 && <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">No checks: Pulse will list the service but can&apos;t tell if it is up.</p>}
            {f.checks.map((c, i) => (
              <div key={i} className="space-y-2 rounded-xl border p-3">
                <div className="grid items-end gap-3 sm:grid-cols-[13rem_minmax(0,1fr)_6.5rem_auto]">
                  <Field label="Check" htmlFor={`ck-k${i}`}><Select value={c.kind} onValueChange={(v) => setCheck(i, { kind: v as CheckKind, useHealthToken: v === "deep" ? c.useHealthToken : false, target: needsPath(v as CheckKind) ? c.target || "/" : "" })}><SelectTrigger id={`ck-k${i}`} className="w-full"><SelectValue /></SelectTrigger><SelectContent>{CHECKS.map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent></Select></Field>
                  {needsPath(c.kind) && <Field label="Path" htmlFor={`ck-p${i}`}><Input id={`ck-p${i}`} className="font-mono text-xs" value={c.target} onChange={(e) => setCheck(i, { target: e.target.value })} placeholder="/health" /></Field>}
                  {needsPath(c.kind) && <Field label="Expect status" htmlFor={`ck-s${i}`}><Input id={`ck-s${i}`} inputMode="numeric" placeholder="any 2xx" value={c.expectStatus ?? ""} onChange={(e) => setCheck(i, { expectStatus: e.target.value ? Number(e.target.value.replace(/\D/g, "")) : null })} /></Field>}
                  <Button type="button" size="icon" variant="ghost" className="size-9 justify-self-end sm:col-start-4" aria-label="Remove this check" onClick={() => set("checks", f.checks.filter((_, j) => j !== i))}><Trash2 /></Button>
                </div>
                {needsPath(c.kind) && <Field label="Page must contain (optional)" htmlFor={`ck-x${i}`}><Input id={`ck-x${i}`} value={c.expectText ?? ""} onChange={(e) => setCheck(i, { expectText: e.target.value })} maxLength={200} placeholder="e.g. Sign in" /></Field>}
                <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground"><span>{CHECKS.find((x) => x[0] === c.kind)?.[2]}</span><label className="flex items-center gap-2">Main check<Switch checked={c.primary} onCheckedChange={(v) => setCheck(i, { primary: v })} aria-label="Main check" /></label></div>
              </div>
            ))}
          </div>
          <div className="space-y-2">
            <label className="flex items-center justify-between rounded-lg border p-3 text-sm"><span>Show on the public status page<span className="block text-xs text-muted-foreground">Only the name and whether it is up.</span></span><Switch checked={f.showPublic} onCheckedChange={(v) => set("showPublic", v)} /></label>
            {leadish && <label className="flex items-center justify-between rounded-lg border p-3 text-sm"><span>Internal address<span className="block text-xs text-muted-foreground">A server inside YPF&apos;s own network. Only the lead or an analyst can set this.</span></span><Switch checked={f.internal} onCheckedChange={(v) => set("internal", v)} /></label>}
            {service && <label className="flex items-center justify-between rounded-lg border p-3 text-sm"><span>Checking switched on<span className="block text-xs text-muted-foreground">Switch off to pause checks without removing it.</span></span><Switch checked={f.enabled} onCheckedChange={(v) => set("enabled", v)} /></label>}
          </div>
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={go.isPending || !valid} onClick={() => go.mutate()}>{service ? "Save" : "Register"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function RemoveServiceDialog({ admin, service, onClose }: { admin: RunAdmin; service: Service; onClose: () => void }) {
  const qc = useQueryClient()
  const router = useRouter()
  const go = useMutation({
    mutationFn: () => admin.removeService(service.id),
    onSuccess: () => { toast.success(`${service.name} removed`); void qc.invalidateQueries({ queryKey: ["services"] }); void qc.invalidateQueries({ queryKey: ["overview"] }); onClose(); router.push("/services") },
    onError: (e) => toast.error(errorMessage(e)),
  })
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Remove {service.name}?</DialogTitle><DialogDescription>Pulse stops checking it and its history is deleted. This can&apos;t be undone. Only the lead or an analyst can do it.</DialogDescription></DialogHeader>
        <DialogFooter><Button variant="outline" onClick={onClose}>Keep it</Button><Button variant="destructive" disabled={go.isPending} onClick={() => go.mutate()}>Remove</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
