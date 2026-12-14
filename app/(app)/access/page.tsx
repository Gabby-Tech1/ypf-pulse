"use client"

/** Access: who holds admin accounts in YPF's outside services (and whether MFA is on), and leaver checklists from People. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { CheckCircle2, KeyRound, UserMinus, UserPlus } from "lucide-react"
import { toast } from "sonner"
import { ErrorState, LoadingRows, PageHeader, ToneBadge } from "@/components/common"
import { rel, Section } from "@/components/pulse/bits"
import { useState } from "react"
import { Field } from "@/components/kit/detail"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { SearchSelect, type SearchOption } from "@/components/ui/search-select"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { pulse } from "@/lib/data"
import { errorMessage } from "@/lib/api-error"
import { firstName, nameOf } from "@/lib/mock/seed"
import { P } from "@/lib/permissions"
import { useSession } from "@/lib/session"
import { cn } from "@/lib/utils"
import { PersonName } from "@/components/person-avatar"
import { AccessReviews, SensitiveAccess } from "@/components/pulse/defence-extras"
import { AdminAccountDialog } from "@/components/pulse/admin-account-dialog"
import { DATA_SOURCE } from "@/lib/data"

export default function AccessPage() {
  const qc = useQueryClient()
  const { can } = useSession()
  const q = useQuery({ queryKey: ["access"], queryFn: () => pulse.access() })
  const [adding, setAdding] = useState(false)
  const [addingAccount, setAddingAccount] = useState(false)
  const setMfa = useMutation({ mutationFn: (v: { id: string; mfa: "on" | "off" | "unknown" }) => pulse.setAccount(v.id, { mfa: v.mfa }), onSuccess: () => { toast.success("Reviewed"); void qc.invalidateQueries({ queryKey: ["access"] }) }, onError: (e) => toast.error(errorMessage(e)) })
  const tick = useMutation({ mutationFn: (v: { id: string; i: number; done: boolean }) => pulse.tickLeaver(v.id, v.i, v.done), onSuccess: () => { void qc.invalidateQueries({ queryKey: ["access"] }); void qc.invalidateQueries({ queryKey: ["tasks"] }) }, onError: (e) => toast.error(errorMessage(e)) })
  if (q.error) return <ErrorState error={q.error} />
  if (!q.data) return <LoadingRows rows={6} />
  const { accounts, leavers } = q.data
  const noMfa = accounts.filter((a) => a.mfa !== "on")
  return (
    <>
      <PageHeader title="Access" description="Admin accounts in the outside services YPF depends on, and what to close when someone leaves. YPF app roles are managed in the UMS and removed automatically." />
      {noMfa.length > 0 && <div className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm"><KeyRound className="mt-0.5 size-5 text-amber-600" /><p><strong>Two-step sign-in isn&apos;t confirmed on {noMfa.length} admin account{noMfa.length > 1 ? "s" : ""}:</strong> {noMfa.map((a) => `${a.system} (${a.account})`).join(", ")}. These are the keys to YPF; turn it on today.</p></div>}
      <Section title="Admin accounts" description="Who holds the keys outside YPF's own apps" actions={DATA_SOURCE === "api" && can(P.ACCESS) && <Button size="sm" variant="outline" onClick={() => setAddingAccount(true)}><UserPlus /> Record an account</Button>}>
        <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-sm">
          <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="px-5 py-2 font-medium">Service</th><th className="font-medium">Account</th><th className="font-medium">Held by</th><th className="font-medium">Two-step sign-in</th><th className="pr-5 font-medium">Last reviewed</th></tr></thead>
          <tbody className="divide-y">{accounts.length === 0 && <tr><td colSpan={5} className="px-5 py-6 text-center text-sm text-muted-foreground">No outside admin accounts recorded yet.</td></tr>}{accounts.map((a) => (
            <tr key={a.id} className={cn(a.mfa === "off" && "bg-red-500/5")}>
              <td className="px-5 py-2.5 font-medium">{a.system}</td><td>{a.account}</td><td><span className="flex flex-wrap gap-x-3 gap-y-1">{a.holders.map((h) => <PersonName key={h} id={h} name={nameOf(h)} />)}</span></td>
              <td>{can(P.ACCESS) ? <Select value={a.mfa} onValueChange={(v) => setMfa.mutate({ id: a.id, mfa: v as "on" | "off" | "unknown" })}><SelectTrigger size="sm" className="h-8 w-32"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="on">On</SelectItem><SelectItem value="off">Off</SelectItem><SelectItem value="unknown">Not checked</SelectItem></SelectContent></Select> : <ToneBadge tone={a.mfa === "on" ? "good" : a.mfa === "off" ? "bad" : "warn"}>{a.mfa === "on" ? "On" : a.mfa === "off" ? "Off" : "Not checked"}</ToneBadge>}</td>
              <td className="pr-5 text-xs text-muted-foreground">{a.reviewedAt ? rel(a.reviewedAt) : "never"}</td>
            </tr>
          ))}</tbody>
        </table></div>
      </Section>
      <Section title={<span className="flex items-center gap-2"><UserMinus className="size-4" /> Leavers</span>} description="Created automatically when People records someone's last day, from what they hold: admin accounts, devices and app roles" actions={can(P.ACCESS) && <Button size="sm" variant="outline" onClick={() => setAdding(true)}><UserPlus /> Add a leaver</Button>}>
        <div className="divide-y">{leavers.map((l) => { const done = l.items.filter((i) => i.done).length; return (
          <div key={l.id} className="space-y-2 px-5 py-4">
            <div className="flex flex-wrap items-center gap-2"><p className="mr-auto font-medium">{l.person} <span className="font-normal text-muted-foreground">· {l.title} · last day {new Date(`${l.lastDay}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span></p>{l.closedAt ? <ToneBadge tone="good"><CheckCircle2 className="size-3" /> All closed</ToneBadge> : <ToneBadge tone="warn">{done} of {l.items.length} done</ToneBadge>}</div>
            <ul className="space-y-1.5">{l.items.map((it, i) => (
              <li key={i}><label className={cn("flex items-center gap-2.5 text-sm", can(P.ACCESS) && "cursor-pointer")}><input type="checkbox" className="size-4 accent-[color:var(--primary)]" disabled={!can(P.ACCESS) || it.by === "system"} checked={it.done} onChange={(e) => tick.mutate({ id: l.id, i, done: e.target.checked })} /><span className={cn(it.done && "text-muted-foreground line-through")}>{it.label}</span>{it.done && it.by && <span className="text-[11px] text-muted-foreground">{it.by === "system" ? "automatic" : firstName(it.by)} {rel(it.at)}</span>}</label></li>
            ))}</ul>
          </div>
        ) })}</div>
      </Section>
      <SensitiveAccess />
      <AccessReviews />
      {adding && <AddLeaver onClose={() => setAdding(false)} />}
      {addingAccount && <AdminAccountDialog onClose={() => setAddingAccount(false)} />}
    </>
  )
}

function AddLeaver({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient()
  const pick = useQuery({ queryKey: ["pickers"], queryFn: () => pulse.pickers() })
  const [person, setPerson] = useState("")
  const [lastDay, setLastDay] = useState(() => new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10))
  const go = useMutation({ mutationFn: () => pulse.addLeaver(person, lastDay), onSuccess: () => { toast.success("Checklist created from what they hold"); void qc.invalidateQueries({ queryKey: ["access"] }); void qc.invalidateQueries({ queryKey: ["tasks"] }); onClose() }, onError: (e) => toast.error(errorMessage(e)) })
  const options: SearchOption[] = (pick.data?.people ?? []).map((p) => ({ value: p.id, label: p.name, hint: `${p.title} · ${p.email}`, keywords: [p.email, p.title, ...p.apps] }))
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="grid-cols-[minmax(0,1fr)] sm:max-w-md">
        <DialogHeader><DialogTitle>Add a leaver</DialogTitle><DialogDescription>Usually People sends this when HR starts an exit. Add one here for contractors or volunteers People doesn&apos;t manage.</DialogDescription></DialogHeader>
        <div className="space-y-3">
          <Field label="Who" htmlFor="al-p"><SearchSelect id="al-p" options={options} value={person} onChange={setPerson} placeholder="Search by name or email" searchPlaceholder="Type a name, email or team…" /></Field>
          <Field label="Last day" htmlFor="al-d"><Input id="al-d" type="date" value={lastDay} onChange={(e) => setLastDay(e.target.value)} /></Field>
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={go.isPending || !person} onClick={() => go.mutate()}>Create checklist</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
