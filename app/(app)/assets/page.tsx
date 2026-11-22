"use client"

/** Assets: what Pulse watches and scans, with owners. Nothing is scanned until YPF proves it owns it. */
import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { BadgeCheck, Cloud, Globe, Plus, Server, ShieldQuestion, Store } from "lucide-react"
import { toast } from "sonner"
import { ErrorState, LoadingRows, PageHeader, ToneBadge } from "@/components/common"
import { Field } from "@/components/kit/detail"
import { rel } from "@/components/pulse/bits"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { pulse } from "@/lib/data"
import { errorMessage } from "@/lib/api-error"
import { DEMO_USERS, nameOf } from "@/lib/mock/seed"
import { P } from "@/lib/permissions"
import type { Asset } from "@/lib/pulse/types"
import { useSession } from "@/lib/session"

const TYPE: Record<Asset["type"], { label: string; icon: typeof Globe }> = { repo: { label: "Code repo", icon: BadgeCheck }, app: { label: "App", icon: Server }, domain: { label: "Domain", icon: Globe }, host: { label: "Server", icon: Server }, cloud: { label: "Cloud resource", icon: Cloud }, third_party: { label: "Third party", icon: Store } }
const HOW: Record<NonNullable<Asset["verifyMethod"]>, string> = { github_app: "GitHub app installed", dns_txt: "DNS record", well_known: "File on the server", manual: "Checked by hand" }

export default function AssetsPage() {
  const qc = useQueryClient()
  const { can } = useSession()
  const q = useQuery({ queryKey: ["assets"], queryFn: () => pulse.assets() })
  const [adding, setAdding] = useState(false)
  const [verifying, setVerifying] = useState<Asset | null>(null)
  if (q.error) return <ErrorState error={q.error} />
  if (!q.data) return <LoadingRows rows={8} />
  const unverified = q.data.filter((a) => !a.verifiedAt && a.type !== "third_party")
  return (
    <>
      <PageHeader title="Assets" description="Everything Pulse watches, with an owner. Pulse only scans what YPF has proven it owns, so it can never be pointed at someone else's site." actions={can(P.ASSETS) && <Button onClick={() => setAdding(true)}><Plus /> Add asset</Button>} />
      {unverified.length > 0 && <div className="flex items-center gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm"><ShieldQuestion className="size-5 text-amber-600" /><p className="flex-1"><strong>{unverified.map((a) => a.name).join(", ")}</strong> {unverified.length > 1 ? "aren't" : "isn't"} being scanned yet: prove ownership first.</p></div>}
      <div className="surface overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="px-5 py-2.5 font-medium">Asset</th><th className="font-medium">Owner</th><th className="font-medium">Importance</th><th className="font-medium">Holds</th><th className="font-medium">Scanning</th><th className="pr-5" /></tr></thead>
          <tbody className="divide-y">{q.data.map((a) => { const T = TYPE[a.type]; return (
            <tr key={a.id}>
              <td className="px-5 py-3"><span className="flex items-center gap-2.5"><T.icon className="size-4 text-muted-foreground" /><span><span className="block font-medium">{a.name}</span><span className="text-xs text-muted-foreground">{T.label} · {a.exposure === "internet" ? "on the internet" : "internal"}</span></span></span></td>
              <td>{nameOf(a.owner)}</td>
              <td><ToneBadge tone={a.criticality === "crown" ? "bad" : a.criticality === "high" ? "warn" : "muted"} dot={false}>{a.criticality === "crown" ? "Crown jewel" : a.criticality[0].toUpperCase() + a.criticality.slice(1)}</ToneBadge></td>
              <td className="text-xs text-muted-foreground">{a.dataHeld.join(", ") || "—"}</td>
              <td className="text-xs">{a.type === "third_party" ? <span className="text-muted-foreground">Never scanned (not ours)</span> : a.verifiedAt ? <span className="text-emerald-600">On · {HOW[a.verifyMethod!]} · {rel(a.verifiedAt)}</span> : <span className="font-medium text-amber-600">Waiting for proof</span>}</td>
              <td className="pr-5 text-right">{!a.verifiedAt && a.type !== "third_party" && can(P.ASSETS) && <Button size="sm" variant="outline" onClick={() => setVerifying(a)}>Prove ownership</Button>}</td>
            </tr>
          ) })}</tbody>
        </table>
      </div>
      {adding && <AddAsset onClose={() => setAdding(false)} />}
      {verifying && <Verify a={verifying} onClose={() => setVerifying(null)} onDone={() => void qc.invalidateQueries({ queryKey: ["assets"] })} />}
    </>
  )
}

function Verify({ a, onClose, onDone }: { a: Asset; onClose: () => void; onDone: () => void }) {
  const token = `ypf-pulse-verify=${a.id.replace(/[^a-z0-9]/gi, "")}7f3k2`
  const go = useMutation({ mutationFn: () => pulse.verifyAsset(a.id), onSuccess: () => { toast.success("Found it. Scanning starts tonight."); onDone(); onClose() }, onError: (e) => toast.error(errorMessage(e)) })
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>Prove YPF owns {a.name}</DialogTitle><DialogDescription>Pulse only scans what we can prove is ours.</DialogDescription></DialogHeader>
        <div className="space-y-3 text-sm">
          {a.type === "repo" ? <p>Install the <strong>YPF Pulse GitHub app</strong> on this repository (read code and security alerts, write issues). Then check below.</p> : a.type === "domain" ? <>
            <p>Add this <strong>TXT record</strong> to the domain&apos;s DNS:</p>
            <pre className="overflow-x-auto rounded-lg bg-muted p-3 font-mono text-xs">{a.name.split(" ")[0]}  TXT  &quot;{token}&quot;</pre>
          </> : <>
            <p>Put this text in a file at <span className="font-mono">/.well-known/ypf-pulse.txt</span> on the server:</p>
            <pre className="overflow-x-auto rounded-lg bg-muted p-3 font-mono text-xs">{token}</pre>
          </>}
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Later</Button><Button disabled={go.isPending} onClick={() => go.mutate()}>{go.isPending ? "Checking…" : "Check now"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function AddAsset({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient()
  const [f, setF] = useState({ type: "domain" as Asset["type"], name: "", owner: "u-yawb", criticality: "high" as Asset["criticality"], exposure: "internet" as Asset["exposure"], data: "" })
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
            <Field label="Owner" htmlFor="aa-o"><Select value={f.owner} onValueChange={(v) => setF({ ...f, owner: v })}><SelectTrigger id="aa-o" className="w-full"><SelectValue /></SelectTrigger><SelectContent>{DEMO_USERS.filter((u) => u.roles.some((r) => r !== "pulse.board_viewer")).map((u) => <SelectItem key={u.constituentId} value={u.constituentId}>{u.fullName}</SelectItem>)}</SelectContent></Select></Field>
            <Field label="Exposure" htmlFor="aa-e"><Select value={f.exposure} onValueChange={(v) => setF({ ...f, exposure: v as Asset["exposure"] })}><SelectTrigger id="aa-e" className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="internet">On the internet</SelectItem><SelectItem value="internal">Internal only</SelectItem></SelectContent></Select></Field>
          </div>
          <Field label="Data it holds (comma-separated)" htmlFor="aa-d"><Input id="aa-d" value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} placeholder="e.g. money, staff PII, children" /></Field>
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={go.isPending} onClick={() => go.mutate()}>Add</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
