"use client"

/** Assets: what Pulse watches and scans, with owners. Nothing is scanned until YPF proves it owns it. */
import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { BadgeCheck, Cloud, Globe, Laptop, KeyRound, Plus, RefreshCw, Server, ShieldQuestion, Store } from "lucide-react"
import { toast } from "sonner"
import { EmptyState, ErrorState, LoadingRows, PageHeader, ToneBadge } from "@/components/common"
import { Field } from "@/components/kit/detail"
import { rel } from "@/components/pulse/bits"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { pulse } from "@/lib/data"
import { errorMessage, isStepUpError } from "@/lib/api-error"
import { nameOf } from "@/lib/mock/seed"
import { P } from "@/lib/permissions"
import { exposureExtra, type Proof } from "@/lib/api/pulse/exposure"
import { useStepUp } from "@/components/step-up"
import { IS_API, OwnerSelect, ScanConnections } from "@/components/pulse/exposure-extras"
import { Textarea } from "@/components/ui/textarea"
import type { Asset } from "@/lib/pulse/types"
import { useSession } from "@/lib/session"
import { PersonName } from "@/components/person-avatar"

const TYPE: Record<Asset["type"], { label: string; icon: typeof Globe }> = { repo: { label: "Code repo", icon: BadgeCheck }, app: { label: "App", icon: Server }, domain: { label: "Domain", icon: Globe }, host: { label: "Server", icon: Server }, cloud: { label: "Cloud resource", icon: Cloud }, third_party: { label: "Third party", icon: Store }, device: { label: "Staff device", icon: Laptop } }
const HOW: Record<NonNullable<Asset["verifyMethod"]>, string> = { github_app: "GitHub app installed", dns_txt: "DNS record", well_known: "File on the server", manual: "Checked by hand" }

export default function AssetsPage() {
  const qc = useQueryClient()
  const { can } = useSession()
  const q = useQuery({ queryKey: ["assets"], queryFn: () => pulse.assets() })
  const [adding, setAdding] = useState(false)
  const [verifying, setVerifying] = useState<Asset | null>(null)
  const scan = useMutation({ mutationFn: (id: string) => exposureExtra.scanNow(id), onSuccess: (r) => { toast.success(`Checked ${r.checked.length} areas: ${r.found} found, ${r.closed} closed${r.couldNotRun.length ? `, ${r.couldNotRun.length} could not run` : ""}`); void qc.invalidateQueries({ queryKey: ["assets"] }); void qc.invalidateQueries({ queryKey: ["findings"] }) }, onError: (e) => toast.error(errorMessage(e)) })
  if (q.error) return <ErrorState error={q.error} />
  if (!q.data) return <LoadingRows rows={8} />
  const unverified = q.data.filter((a) => !a.verifiedAt && a.type !== "third_party")
  return (
    <>
      <PageHeader title="Assets" description="Everything Pulse watches, with an owner. Pulse only scans what YPF has proven it owns, so it can never be pointed at someone else's site." actions={can(P.ASSETS) && <Button onClick={() => setAdding(true)}><Plus /> Add asset</Button>} />
      {unverified.length > 0 && <div className="flex items-center gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm"><ShieldQuestion className="size-5 text-amber-600" /><p className="flex-1"><strong>{unverified.map((a) => a.name).join(", ")}</strong> {unverified.length > 1 ? "aren't" : "isn't"} being scanned yet: prove ownership first.</p></div>}
      {q.data.length === 0 ? <EmptyState icon={Globe} title="No assets yet" description="Add the repositories, apps and domains YPF owns. Pulse scans only what has been proven to be ours." action={can(P.ASSETS) ? <Button onClick={() => setAdding(true)}><Plus /> Add an asset</Button> : undefined} /> : (
      <div className="surface overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="px-5 py-2.5 font-medium">Asset</th><th className="font-medium">Owner</th><th className="font-medium">Importance</th><th className="font-medium">Holds</th><th className="font-medium">Scanning</th><th className="pr-5" /></tr></thead>
          <tbody className="divide-y">{q.data.map((a) => { const T = TYPE[a.type]; return (
            <tr key={a.id}>
              <td className="px-5 py-3"><span className="flex items-center gap-2.5"><T.icon className="size-4 text-muted-foreground" /><span><span className="block font-medium">{a.name}</span><span className="text-xs text-muted-foreground">{T.label} · {a.exposure === "internet" ? "on the internet" : "internal"}</span></span></span></td>
              <td><PersonName id={a.owner} name={nameOf(a.owner)} /></td>
              <td><ToneBadge tone={a.criticality === "crown" ? "bad" : a.criticality === "high" ? "warn" : "muted"} dot={false}>{a.criticality === "crown" ? "Crown jewel" : a.criticality[0].toUpperCase() + a.criticality.slice(1)}</ToneBadge></td>
              <td className="text-xs text-muted-foreground">{a.dataHeld.join(", ") || "—"}</td>
              <td className="text-xs">{a.type === "third_party" ? <span className="text-muted-foreground">Never scanned (not ours)</span> : a.verifiedAt ? <span className="text-emerald-600">On · {HOW[a.verifyMethod!]} · {rel(a.verifiedAt)}</span> : <span className="font-medium text-amber-600">Waiting for proof</span>}</td>
              <td className="pr-5 text-right">{IS_API && a.verifiedAt && ["domain", "app", "host"].includes(a.type) && can(P.SCANS_RUN) && <Button size="sm" variant="ghost" disabled={scan.isPending} onClick={() => scan.mutate(a.id)}><RefreshCw className={scan.isPending && scan.variables === a.id ? "animate-spin" : ""} /> Scan now</Button>}{!a.verifiedAt && a.type !== "third_party" && can(P.ASSETS) && <Button size="sm" variant="outline" onClick={() => setVerifying(a)}>Prove ownership</Button>}</td>
            </tr>
          ) })}</tbody>
        </table>
      </div>)}
      {IS_API && <ScanConnections assets={q.data} can={can(P.POLICY)} />}
      {adding && <AddAsset onClose={() => setAdding(false)} />}
      {verifying && <Verify a={verifying} onClose={() => setVerifying(null)} onDone={() => void qc.invalidateQueries({ queryKey: ["assets"] })} />}
    </>
  )
}

function Verify({ a, onClose, onDone }: { a: Asset; onClose: () => void; onDone: () => void }) {
  const withStepUp = useStepUp()
  const { can } = useSession()
  const [reason, setReason] = useState("")
  const proof = useQuery({ queryKey: ["proof", a.id], queryFn: () => exposureExtra.proof(a.id), enabled: IS_API && ["domain", "app", "host"].includes(a.type) })
  const token = a.verifyToken ? `ypf-pulse-verify=${a.verifyToken}` : `ypf-pulse-verify=${a.id.replace(/[^a-z0-9]/gi, "")}7f3k2`
  const done = (msg: string) => () => { toast.success(msg); onDone(); onClose() }
  const go = useMutation({ mutationFn: (m?: "dns_txt" | "well_known") => pulse.verifyAsset(a.id, m), onSuccess: done("Found it. Scanning can start."), onError: (e) => toast.error(errorMessage(e)) })
  const manual = useMutation({ mutationFn: () => withStepUp(() => pulse.verifyAsset(a.id, "manual", reason), "Confirm ownership by hand"), onSuccess: done("Confirmed by hand and recorded."), onError: (e) => { if (!isStepUpError(e)) toast.error(errorMessage(e)) } })
  const web = ["domain", "app", "host"].includes(a.type)
  const p: Proof | undefined = proof.data
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>Prove YPF owns {a.name}</DialogTitle><DialogDescription>Pulse only scans what we can prove is ours.</DialogDescription></DialogHeader>
        <div className="space-y-3 text-sm">
          {web ? <>
            <p>Add this <strong>TXT record</strong> in DNS (on the name, or on <span className="font-mono">_ypf-pulse.{a.name}</span>):</p>
            <pre className="overflow-x-auto rounded-lg bg-muted p-3 font-mono text-xs">{p?.dns?.name ?? a.name}  TXT  &quot;{p?.dns?.value ?? token}&quot;</pre>
            <p>Or put the same text in a file at <span className="font-mono">{p?.wellKnown?.url ?? `https://${a.name}/.well-known/ypf-pulse.txt`}</span>.</p>
          </> : <p>{a.type === "repo" ? "Repositories are confirmed by the security lead, who checks that YPF owns it on GitHub." : "This is confirmed by the security lead."}</p>}
          {IS_API && !web && can(P.POLICY) && <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="How do you know YPF owns this? (kept in the audit log)" aria-label="Reason" />}
          {IS_API && !web && !can(P.POLICY) && <p className="text-muted-foreground">Ask the lead to confirm it.</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Later</Button>
          {web && IS_API && <Button variant="outline" disabled={go.isPending} onClick={() => go.mutate("well_known")}>Check the file</Button>}
          {web && <Button disabled={go.isPending} onClick={() => go.mutate(IS_API ? "dns_txt" : undefined)}>{go.isPending ? "Checking…" : IS_API ? "Check DNS" : "Check now"}</Button>}
          {!web && IS_API && can(P.POLICY) && <Button disabled={manual.isPending || reason.trim().length < 10} onClick={() => manual.mutate()}><KeyRound /> Confirm with PIN</Button>}
          {!web && !IS_API && <Button disabled={go.isPending} onClick={() => go.mutate(undefined)}>Check now</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function AddAsset({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient()
  const [f, setF] = useState({ type: "domain" as Asset["type"], name: "", owner: IS_API ? "" : "u-yawb", criticality: "high" as Asset["criticality"], exposure: "internet" as Asset["exposure"], data: "" })
  const go = useMutation({ mutationFn: () => pulse.addAsset({ type: f.type, name: f.name, owner: f.owner, criticality: f.criticality, exposure: f.exposure, dataHeld: f.data.split(",").map((x) => x.trim()).filter(Boolean) }), onSuccess: () => { toast.success("Added. Prove ownership to start scanning."); void qc.invalidateQueries({ queryKey: ["assets"] }); onClose() }, onError: (e) => toast.error(errorMessage(e)) })
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Add an asset</DialogTitle><DialogDescription>A repo, app, domain, server, cloud resource or third party.</DialogDescription></DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Type" htmlFor="aa-t"><Select value={f.type} onValueChange={(v) => setF({ ...f, type: v as Asset["type"] })}><SelectTrigger id="aa-t" className="w-full"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(TYPE).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}</SelectContent></Select></Field>
            <Field label="Importance" htmlFor="aa-c"><Select value={f.criticality} onValueChange={(v) => setF({ ...f, criticality: v as Asset["criticality"] })}><SelectTrigger id="aa-c" className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="crown">Crown jewel</SelectItem><SelectItem value="high">High</SelectItem><SelectItem value="medium">Medium</SelectItem><SelectItem value="low">Low</SelectItem></SelectContent></Select></Field>
          </div>
          <Field label="Name" htmlFor="aa-n"><Input id="aa-n" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. donate.ypfafrica.org" /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Owner" htmlFor="aa-o"><OwnerSelect id="aa-o" value={f.owner} onChange={(v) => setF({ ...f, owner: v })} /></Field>
            <Field label="Exposure" htmlFor="aa-e"><Select value={f.exposure} onValueChange={(v) => setF({ ...f, exposure: v as Asset["exposure"] })}><SelectTrigger id="aa-e" className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="internet">On the internet</SelectItem><SelectItem value="internal">Internal only</SelectItem></SelectContent></Select></Field>
          </div>
          <Field label="Data it holds (comma-separated)" htmlFor="aa-d"><Input id="aa-d" value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} placeholder="e.g. money, staff PII, children" /></Field>
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={go.isPending} onClick={() => go.mutate()}>Add</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
