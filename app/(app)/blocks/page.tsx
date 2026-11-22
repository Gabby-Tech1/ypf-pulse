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
import { pulse } from "@/lib/data"
import { errorMessage, isStepUpError } from "@/lib/api-error"
import { ACTION_LABEL } from "@/lib/pulse/labels"
import { firstName } from "@/lib/mock/seed"
import { P } from "@/lib/permissions"
import type { Action } from "@/lib/pulse/types"
import { useSession } from "@/lib/session"
import { cn } from "@/lib/utils"

const BIG: { kind: Action["kind"]; label: string; hint: string; icon: typeof LogOut; subject: string }[] = [
  { kind: "revoke_sessions", label: "Sign someone out everywhere", hint: "Ends every session for one person in every YPF app", icon: LogOut, subject: "Their email" },
  { kind: "disable_account", label: "Disable an account", hint: "Needs a second person unless there's an active takeover alert", icon: UserX, subject: "Their email" },
  { kind: "payouts_freeze", label: "Freeze Finance payouts", hint: "Uses Finance's own freeze; Finance's rules decide when it lifts", icon: PauseCircle, subject: "Scope (e.g. all payouts)" },
  { kind: "maintenance", label: "Take an app offline", hint: "Shows a maintenance page in that app", icon: Power, subject: "App (e.g. Studio)" },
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
  const [ip, setIp] = useState("")
  const [hours, setHours] = useState("4")
  const [reason, setReason] = useState("")
  const go = useMutation({ mutationFn: () => pulse.takeAction("ip_block", ip, reason, Number(hours)), onSuccess: () => { toast.success(`${ip} blocked for ${hours} h`); onDone(); onClose() }, onError: (e) => toast.error(errorMessage(e)) })
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader><DialogTitle>Block an address</DialogTitle><DialogDescription>Stops requests from it to every YPF app. Ends by itself; at most 24 hours. Office and internal ranges can&apos;t be blocked.</DialogDescription></DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-[1fr_90px] gap-3"><Field label="IP address or range" htmlFor="nb-ip"><Input id="nb-ip" value={ip} onChange={(e) => setIp(e.target.value)} placeholder="e.g. 45.148.10.7 or 45.148.10.0/24" /></Field><Field label="Hours" htmlFor="nb-h"><Input id="nb-h" inputMode="numeric" value={hours} onChange={(e) => setHours(e.target.value.replace(/\D/g, ""))} /></Field></div>
          <Field label="Why" htmlFor="nb-r"><Input id="nb-r" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Scanning the API for admin pages" /></Field>
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={go.isPending} onClick={() => go.mutate()}>Block</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function BigAction({ b, onClose, onDone }: { b: (typeof BIG)[number]; onClose: () => void; onDone: () => void }) {
  const withStepUp = useStepUp()
  const [subject, setSubject] = useState("")
  const [reason, setReason] = useState("")
  const go = useMutation({ mutationFn: () => withStepUp(() => pulse.takeAction(b.kind, subject, reason), b.label), onSuccess: () => { toast.success(`${ACTION_LABEL[b.kind]}. The lead has been told.`); onDone(); onClose() }, onError: (e) => { if (!isStepUpError(e)) toast.error(errorMessage(e)) } })
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>{b.label}</DialogTitle><DialogDescription>{b.hint}. This is recorded with your name and reason.</DialogDescription></DialogHeader>
        <div className="space-y-3">
          <Field label={b.subject} htmlFor="ba-s"><Input id="ba-s" value={subject} onChange={(e) => setSubject(e.target.value)} /></Field>
          <Field label="Why" htmlFor="ba-r"><Input id="ba-r" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Confirmed account takeover; owner called" /></Field>
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="destructive" disabled={go.isPending || subject.trim().length < 2} onClick={() => go.mutate()}><KeyRound /> Confirm with PIN</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

