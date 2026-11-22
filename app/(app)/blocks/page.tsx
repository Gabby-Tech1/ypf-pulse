"use client"

/**
 * Blocks: what Pulse (or a person) has blocked right now, with one-click lift.
 * Automatic actions are limited to three reversible kinds and always expire;
 * anything bigger needs a person with the approval PIN.
 */
import { Suspense, useEffect, useState } from "react"
import { useSearchParams } from "next/navigation"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Ban, Clock, KeyRound, LogOut, PauseCircle, Power, ShieldBan, ShieldCheck, UserX } from "lucide-react"
import { toast } from "sonner"
import { ErrorState, LoadingRows, PageHeader, ToneBadge } from "@/components/common"
import { useConfirm } from "@/components/confirm"
import { Callout, Field } from "@/components/kit/detail"
import { rel, Section } from "@/components/pulse/bits"
import { useStepUp } from "@/components/step-up"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { SearchSelect, type SearchOption } from "@/components/ui/search-select"
import { pulse } from "@/lib/data"
import { errorMessage, isStepUpError } from "@/lib/api-error"
import { ACTION_LABEL } from "@/lib/pulse/labels"
import { firstName } from "@/lib/mock/seed"
import { P } from "@/lib/permissions"
import type { Action } from "@/lib/pulse/types"
import { useSession } from "@/lib/session"
import { cn } from "@/lib/utils"

/** One-tap reasons, so nobody has to type the common ones. */
const REASONS: Partial<Record<Action["kind"], string[]>> = {
  ip_block: ["Password stuffing against staff accounts", "Scanning the API for weaknesses", "Too many requests (possible denial of service)", "Known bad address (threat feed)"],
  revoke_sessions: ["Suspected account takeover", "Device lost or stolen", "Password exposed in a breach", "Left YPF today"],
  disable_account: ["Confirmed account takeover", "Left YPF; access must end now", "Misuse under investigation"],
  payouts_freeze: ["Suspected payment fraud", "Finance account takeover", "Bank details changed unexpectedly"],
  maintenance: ["Under active attack", "Data exposure being investigated", "Emergency fix being deployed"],
}
const FREEZE_SCOPES: SearchOption[] = [
  { value: "All payouts", label: "All payouts", hint: "Supplier payments, payroll, advances and refunds" },
  { value: "Supplier payments", label: "Supplier payments only", hint: "Payment batches to suppliers" },
  { value: "Payroll", label: "Payroll only", hint: "The next payroll release" },
  { value: "Advances and petty cash", label: "Advances and petty cash", hint: "Cash advances and petty cash top-ups" },
]

function ReasonChips({ kind, value, onPick }: { kind: Action["kind"]; value: string; onPick: (r: string) => void }) {
  const list = REASONS[kind] ?? []
  if (!list.length) return null
  return <div className="flex flex-wrap gap-1.5">{list.map((r) => <button key={r} type="button" onClick={() => onPick(r)} className={cn("rounded-full px-2.5 py-1 text-xs ring-1 transition", value === r ? "bg-primary text-primary-foreground ring-primary" : "ring-border hover:ring-primary/40")}>{r}</button>)}</div>
}

const BIG: { kind: Action["kind"]; label: string; hint: string; icon: typeof LogOut; subject: string }[] = [
  { kind: "revoke_sessions", label: "Sign someone out everywhere", hint: "Ends every session for one person in every YPF app", icon: LogOut, subject: "Who" },
  { kind: "disable_account", label: "Disable an account", hint: "Needs a second person unless there's an active takeover alert", icon: UserX, subject: "Whose account" },
  { kind: "payouts_freeze", label: "Freeze Finance payouts", hint: "Uses Finance's own freeze; Finance's rules decide when it lifts", icon: PauseCircle, subject: "What to freeze" },
  { kind: "maintenance", label: "Take an app offline", hint: "Shows a maintenance page in that app", icon: Power, subject: "Which app" },
]

export default function Page() { return <Suspense><Blocks /></Suspense> }

function Blocks() {
  const sp = useSearchParams()
  const qc = useQueryClient()
  const { can } = useSession()
  const ask = useConfirm()
  const q = useQuery({ queryKey: ["actions"], queryFn: () => pulse.actions(), refetchInterval: 30_000 })
  const rules = useQuery({ queryKey: ["rules"], queryFn: () => pulse.rules() })
  const [newBlock, setNewBlock] = useState(false)
  const [big, setBig] = useState<(typeof BIG)[number] | null>(null)
  useEffect(() => { if (sp.get("new")) setNewBlock(true) }, [sp])
  const refresh = () => { for (const k of ["actions", "overview", "alert", "alerts"]) void qc.invalidateQueries({ queryKey: [k] }) }
  const lift = useMutation({ mutationFn: (v: { id: string; note: string }) => pulse.lift(v.id, v.note), onSuccess: () => { toast.success("Lifted"); refresh() }, onError: (e) => toast.error(errorMessage(e)) })
  const extend = useMutation({ mutationFn: (id: string) => pulse.extend(id, 24), onSuccess: () => { toast.success("Extended by 24 hours"); refresh() }, onError: (e) => toast.error(errorMessage(e)) })
  if (q.error) return <ErrorState error={q.error} />
  if (!q.data) return <LoadingRows rows={6} />
  const live = (a: Action) => a.mode !== "dry_run" && !a.liftedAt && (!a.expiresAt || Date.parse(a.expiresAt) > Date.now())
  const active = q.data.filter((a) => live(a) && ["ip_block", "signin_throttle", "session_stepup"].includes(a.kind))
  const standing = q.data.filter((a) => live(a) && !["ip_block", "signin_throttle", "session_stepup"].includes(a.kind))
  const dry = q.data.filter((a) => a.mode === "dry_run")
  const history = q.data.filter((a) => !live(a) && a.mode !== "dry_run")
  const kill = rules.data?.policy.killSwitch
  const onLift = async (a: Action) => {
    const ok = await ask({ title: `Lift the block on ${a.subject}?`, description: "It stops straight away. The lead is told, and it's recorded in the audit log.", confirmLabel: "Lift block" })
    if (ok) lift.mutate({ id: a.id, note: "" })
  }
  return (
    <>
      <PageHeader title="Blocks" description="What's blocked right now. Automatic blocks are limited to three kinds, always expire, and can be lifted in one click." actions={can(P.BLOCKS_LIFT) && <Button onClick={() => setNewBlock(true)}><Ban /> Block an address</Button>} />
      {kill ? <Callout tone="warn" title="Automatic blocking is OFF (kill switch)">Alerts still arrive, but nothing is blocked automatically. The lead can turn it back on in Settings.</Callout>
        : <div className="flex items-center gap-3 rounded-2xl border bg-card p-4 text-sm"><ShieldCheck className="size-5 text-emerald-500" /><p className="flex-1">Automatic blocking is on for {rules.data?.rules.filter((r) => r.mode === "auto").length ?? "…"} rules. It can only block an address (max {rules.data?.policy.maxBlockHours ?? 24} h), slow one account&apos;s sign-in (15 min), or ask one session to re-confirm.</p></div>}
      <Section title={`Active now (${active.length})`}>
        {active.length === 0 ? <p className="p-5 text-sm text-muted-foreground">Nothing is blocked right now.</p> : (
          <ul className="divide-y">{active.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
              <ShieldBan className="size-4 text-violet-500" />
              <span className="min-w-0 flex-1"><span className="block font-medium">{ACTION_LABEL[a.kind]} · <span className="font-mono">{a.subject}</span></span><span className="text-xs text-muted-foreground">{a.reason} · {a.mode === "auto" ? "automatic" : `by ${firstName(a.by)}`} {rel(a.startsAt)}</span></span>
              <span className="flex items-center gap-1 text-xs text-muted-foreground"><Clock className="size-3.5" /> ends {rel(a.expiresAt)}</span>
              {can(P.BLOCKS_LIFT) && <>{a.kind === "ip_block" && <Button size="sm" variant="ghost" onClick={() => extend.mutate(a.id)}>+24 h</Button>}<Button size="sm" variant="outline" onClick={() => void onLift(a)}>Lift</Button></>}
            </li>
          ))}</ul>
        )}
      </Section>
      {standing.length > 0 && <Section title="Standing actions" description="Taken by a person; they stay until someone undoes them in the app concerned"><ul className="divide-y text-sm">{standing.map((a) => <li key={a.id} className="flex flex-wrap items-center gap-3 px-5 py-3"><span className="min-w-0 flex-1"><span className="block font-medium">{ACTION_LABEL[a.kind]} · {a.subject}</span><span className="text-xs text-muted-foreground">{a.reason} · {firstName(a.by)} {rel(a.startsAt)}</span></span></li>)}</ul></Section>}
      {can(P.ACTIONS_HIGH) && (
        <Section title="Bigger actions" description="Never automatic. Each needs your approval PIN and a reason, and the lead is told.">
          <div className="grid gap-3 p-5 sm:grid-cols-2">{BIG.map((b) => <button key={b.kind} onClick={() => setBig(b)} className="flex items-start gap-3 rounded-xl border p-4 text-left transition hover:border-primary/40 hover:bg-muted/40"><b.icon className="mt-0.5 size-5 text-muted-foreground" /><span><span className="block text-sm font-medium">{b.label}</span><span className="text-xs text-muted-foreground">{b.hint}</span></span></button>)}</div>
        </Section>
      )}
      {dry.length > 0 && <Section title="Watch-only rules: what they would have done" description="Rules start here so false alarms show up before they affect anyone"><ul className="divide-y text-sm">{dry.map((a) => <li key={a.id} className="flex flex-wrap items-center gap-3 px-5 py-3"><ToneBadge tone="muted" dot={false}>Would have</ToneBadge><span className="min-w-0 flex-1">{ACTION_LABEL[a.kind]} <span className="font-mono">{a.subject}</span><span className="block text-xs text-muted-foreground">{a.reason}</span></span><span className="text-xs text-muted-foreground">{rel(a.startsAt)}</span></li>)}</ul></Section>}
      <Section title="Recently ended">
        <ul className="divide-y text-sm">{history.map((a) => <li key={a.id} className={cn("flex flex-wrap items-center gap-3 px-5 py-3", a.liftedAt && "bg-amber-500/5")}><span className="min-w-0 flex-1"><span className="block">{ACTION_LABEL[a.kind]} · <span className="font-mono">{a.subject}</span></span><span className="text-xs text-muted-foreground">{a.reason}</span></span><span className="text-right text-xs text-muted-foreground">{a.liftedAt ? <>Lifted by {firstName(a.liftedBy)} {rel(a.liftedAt)}{a.liftNote && <span className="block max-w-xs">“{a.liftNote}”</span>}</> : `Expired ${rel(a.expiresAt)}`}</span></li>)}</ul>
      </Section>
      {newBlock && <NewBlock onClose={() => setNewBlock(false)} onDone={refresh} />}
      {big && <BigAction b={big} onClose={() => setBig(null)} onDone={refresh} />}
    </>
  )
}

function NewBlock({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const pick = useQuery({ queryKey: ["pickers"], queryFn: () => pulse.pickers() })
  const [ip, setIp] = useState("")
  const [hours, setHours] = useState("4")
  const [reason, setReason] = useState("")
  const go = useMutation({ mutationFn: () => pulse.takeAction("ip_block", ip, reason, Number(hours)), onSuccess: () => { toast.success(`${ip} blocked for ${hours} h`); onDone(); onClose() }, onError: (e) => toast.error(errorMessage(e)) })
  const options: SearchOption[] = (pick.data?.addresses ?? []).map((a) => ({ value: a.ip, label: a.ip, hint: a.why, group: "Seen in recent attacks" }))
  const isAllowlisted = pick.data?.allowlist.find((a) => a.cidr.split("/")[0].split(".").slice(0, 3).join(".") === ip.split("/")[0].split(".").slice(0, 3).join("."))
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="grid-cols-[minmax(0,1fr)] sm:max-w-md">
        <DialogHeader><DialogTitle>Block an address</DialogTitle><DialogDescription>Stops requests from it to every YPF app. Ends by itself; at most 24 hours. Office and internal ranges can&apos;t be blocked.</DialogDescription></DialogHeader>
        <div className="space-y-3">
          <Field label="IP address or range" htmlFor="nb-ip" hint={isAllowlisted ? `That's in the allowlist (${isAllowlisted.label}), so it can't be blocked.` : "Pick one from recent attacks, or type a new one (e.g. 45.148.10.7 or 45.148.10.0/24)."}>
            <SearchSelect id="nb-ip" options={options} value={ip} onChange={(v) => setIp(v)} placeholder="Choose or type an address" searchPlaceholder="Search or type an IP…" empty="No recent attackers match. Type the address to use it." allowCustom customLabel={(q) => `Block ${q}`} />
          </Field>
          <div className="space-y-1.5"><p className="text-sm font-medium">For how long</p><div className="flex flex-wrap gap-1.5">{["1", "4", "12", "24"].map((h) => <button key={h} type="button" onClick={() => setHours(h)} className={cn("rounded-full px-3 py-1 text-sm ring-1", hours === h ? "bg-primary text-primary-foreground ring-primary" : "ring-border hover:ring-primary/40")}>{h} hour{h === "1" ? "" : "s"}</button>)}</div></div>
          <div className="space-y-1.5"><p className="text-sm font-medium">Why</p><ReasonChips kind="ip_block" value={reason} onPick={setReason} /><Input id="nb-r" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Or write your own reason" aria-label="Reason" /></div>
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={go.isPending || !ip || !!isAllowlisted} onClick={() => go.mutate()}>Block</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function BigAction({ b, onClose, onDone }: { b: (typeof BIG)[number]; onClose: () => void; onDone: () => void }) {
  const withStepUp = useStepUp()
  const { me } = useSession()
  const pick = useQuery({ queryKey: ["pickers"], queryFn: () => pulse.pickers() })
  const [subject, setSubject] = useState("")
  const [reason, setReason] = useState("")
  const go = useMutation({ mutationFn: () => withStepUp(() => pulse.takeAction(b.kind, subject, reason), b.label), onSuccess: () => { toast.success(`${ACTION_LABEL[b.kind]}. The lead has been told.`); onDone(); onClose() }, onError: (e) => { if (!isStepUpError(e)) toast.error(errorMessage(e)) } })
  const personal = b.kind === "revoke_sessions" || b.kind === "disable_account"
  const options: SearchOption[] = personal
    ? (pick.data?.people ?? []).filter((p) => b.kind !== "disable_account" || p.email !== me?.email).map((p) => ({ value: p.email, label: p.name, hint: `${p.title} · ${p.email}`, group: p.apps.join(", ") === "Pulse" ? "Technical team" : "Staff", keywords: [p.email, p.title, ...p.apps], icon: <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-semibold text-primary">{p.name.split(" ").map((x) => x[0]).slice(0, 2).join("")}</span> }))
    : b.kind === "payouts_freeze" ? FREEZE_SCOPES
    : (pick.data?.apps ?? []).map((a) => ({ value: a, label: `YPF ${a}`, hint: a === "Website" ? "ypfafrica.org" : undefined }))
  const chosen = personal ? pick.data?.people.find((p) => p.email === subject) : null
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="grid-cols-[minmax(0,1fr)] sm:max-w-md">
        <DialogHeader><DialogTitle>{b.label}</DialogTitle><DialogDescription>{b.hint}. This is recorded with your name and reason.</DialogDescription></DialogHeader>
        <div className="space-y-3">
          <Field label={b.subject} htmlFor="ba-s" hint={chosen ? `${chosen.title} · ${chosen.email} · uses ${chosen.apps.join(", ")}` : undefined}>
            <SearchSelect id="ba-s" options={options} value={subject} onChange={(v) => setSubject(v)} placeholder={personal ? "Search by name or email" : b.kind === "payouts_freeze" ? "Choose what to freeze" : "Choose an app"} searchPlaceholder={personal ? "Type a name, email or team…" : "Search…"} empty={personal ? "Nobody with that name or email has a YPF login." : "Nothing matches."} />
          </Field>
          <div className="space-y-1.5"><p className="text-sm font-medium">Why</p><ReasonChips kind={b.kind} value={reason} onPick={setReason} /><Input id="ba-r" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Or write your own reason" aria-label="Reason" /></div>
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="destructive" disabled={go.isPending || !subject || reason.trim().length < 5} onClick={() => go.mutate()}><KeyRound /> Confirm with PIN</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
