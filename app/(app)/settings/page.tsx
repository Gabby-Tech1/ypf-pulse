"use client"

/**
 * Settings: detection rules (with a two-person switch to automatic), the
 * auto-blocking policy and kill switch, fix deadlines, your approval PIN, and
 * the audit log. Policy changes need the lead's PIN and a reason.
 */
import { Suspense, useState } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Download, History, KeyRound, ListChecks, Plus, Power, ShieldCheck, Timer, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { ErrorState, LoadingRows, PageHeader, ToneBadge } from "@/components/common"
import { Callout, Field } from "@/components/kit/detail"
import { rel, Section, SEV, when } from "@/components/pulse/bits"
import { usePinFlow, useStepUp } from "@/components/step-up"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { pulse } from "@/lib/data"
import { errorMessage, isStepUpError } from "@/lib/api-error"
import { downloadCsv } from "@/lib/export"
import { firstName, nameOf } from "@/lib/mock/seed"
import { P } from "@/lib/permissions"
import type { Rule, Severity } from "@/lib/pulse/types"
import { useSession } from "@/lib/session"
import { cn } from "@/lib/utils"

const TABS = [{ id: "rules", label: "Detection rules", icon: ListChecks }, { id: "blocking", label: "Automatic blocking", icon: ShieldCheck }, { id: "deadlines", label: "Fix deadlines", icon: Timer }, { id: "pin", label: "My approval PIN", icon: KeyRound }, { id: "audit", label: "Audit log", icon: History }] as const
const MODE: Record<Rule["mode"], { label: string; tone: "muted" | "info" | "warn" | "brand" }> = { off: { label: "Off", tone: "muted" }, dry_run: { label: "Watch only", tone: "info" }, alert: { label: "Alert", tone: "warn" }, auto: { label: "Alert + automatic", tone: "brand" } }

export default function Page() { return <Suspense><Settings /></Suspense> }

function Settings() {
  const sp = useSearchParams()
  const router = useRouter()
  const path = usePathname()
  const { can } = useSession()
  const tabs = TABS.filter((t) => t.id !== "audit" || can(P.AUDIT))
  const tab = tabs.find((t) => t.id === sp.get("tab")) ?? tabs[0]
  return (
    <>
      <PageHeader title="Settings" description="How Pulse detects and responds. Changes to rules and policy are recorded and the team is told." />
      <div className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav className="space-y-1 lg:sticky lg:top-20 lg:self-start" aria-label="Settings sections">{tabs.map((t) => <button key={t.id} onClick={() => router.replace(`${path}?tab=${t.id}`, { scroll: false })} className={cn("flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm", tab.id === t.id ? "bg-accent font-medium text-accent-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground")}><t.icon className="size-4" /> {t.label}</button>)}</nav>
        <div className="min-w-0 space-y-4">
          {tab.id === "rules" && <Rules />}
          {tab.id === "blocking" && <Blocking />}
          {tab.id === "deadlines" && <Deadlines />}
          {tab.id === "pin" && <Pin />}
          {tab.id === "audit" && <Audit />}
        </div>
      </div>
    </>
  )
}

function Rules() {
  const qc = useQueryClient()
  const { me, can } = useSession()
  const withStepUp = useStepUp()
  const q = useQuery({ queryKey: ["rules"], queryFn: () => pulse.rules() })
  // A change that goes to someone else needs a reason; the lead's own direct changes need their PIN.
  const [asking, setAsking] = useState<{ rule: Rule; mode: Rule["mode"] } | null>(null)
  const [declining, setDeclining] = useState<Rule | null>(null)
  const [text, setText] = useState("")
  const refresh = () => { setAsking(null); setDeclining(null); setText(""); void qc.invalidateQueries({ queryKey: ["rules"] }) }
  const fail = (e: unknown) => { if (!isStepUpError(e)) toast.error(errorMessage(e)) }
  const manage = can(P.RULES_MANAGE)
  const draft = can(P.RULES_DRAFT)
  const set = useMutation({
    mutationFn: (v: { id: string; mode: Rule["mode"]; reason: string; direct: boolean }) => v.direct ? withStepUp(() => pulse.setRuleMode(v.id, v.mode, v.reason), "Change a detection rule") : pulse.setRuleMode(v.id, v.mode, v.reason),
    onSuccess: (r) => { toast.success(r === "requested" ? "Asked. Someone else approves it before it changes." : "Rule updated"); refresh() },
    onError: fail,
  })
  const decide = useMutation({
    mutationFn: (v: { id: string; approve: boolean; note: string }) => withStepUp(() => pulse.decideRuleChange(v.id, v.approve, v.note), v.approve ? "Approve a rule change" : "Decline a rule change"),
    onSuccess: (_, v) => { toast.success(v.approve ? "Approved. The rule has changed." : "Declined"); refresh() },
    onError: fail,
  })
  if (q.error) return <ErrorState error={q.error} />
  if (!q.data) return <LoadingRows />
  // Leads change modes straight away (except to automatic); everyone else asks.
  const pick = (r: Rule, m: Rule["mode"]) => (manage && m !== "auto" ? set.mutate({ id: r.id, mode: m, reason: "", direct: true }) : setAsking({ rule: r, mode: m }))
  return (
    <>
      <Callout tone="info" title="How rules go live">New rules start in <strong>Watch only</strong>: they log what they would have done, so false alarms show up before anyone is affected. Analysts ask for a change and the lead switches it with their PIN. Switching a rule to <strong>automatic</strong> always needs two people, even for the lead.</Callout>
      <Section title="Detection rules">
        <ul className="divide-y">{q.data.rules.map((r) => {
          const p = r.pending
          const mine = p?.by === me?.constituentId
          return (
            <li key={r.id} className="space-y-2 px-5 py-4">
              <div className="flex flex-wrap items-center gap-2"><span className="font-mono text-xs text-muted-foreground">{r.key}</span><span className="mr-auto font-medium">{r.title}</span><ToneBadge tone={SEV[r.severity].tone} dot={false}>{SEV[r.severity].label}</ToneBadge><ToneBadge tone={MODE[r.mode].tone}>{MODE[r.mode].label}</ToneBadge></div>
              <p className="text-sm text-muted-foreground">{r.description} · <span className="font-mono text-xs">{r.params}</span> · {r.hits7d} hit{r.hits7d === 1 ? "" : "s"} in 7 days{r.autoActions.length ? ` · can automatically: ${r.autoActions.map((a) => a.replace("_", " ")).join(", ")}` : " · alert only"}</p>
              {p && (
                <div className="flex flex-wrap items-center gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-xs">
                  <span className="flex-1 text-amber-800 dark:text-amber-200">{mine ? "You" : firstName(p.by)} asked to switch this to <strong>{MODE[p.mode].label}</strong> {rel(p.at)}: &ldquo;{p.reason}&rdquo;. {mine ? "Waiting for someone else to approve." : manage ? "" : "Waiting for the lead."}</span>
                  {manage && !mine && <><Button size="sm" variant="outline" className="h-7" onClick={() => setDeclining(r)}>Decline</Button><Button size="sm" className="h-7" disabled={decide.isPending} onClick={() => decide.mutate({ id: r.id, approve: true, note: "" })}><KeyRound /> Approve</Button></>}
                </div>
              )}
              {(manage || draft) && <div className="flex flex-wrap gap-1.5">{(["off", "dry_run", "alert", "auto"] as const).filter((m) => m !== "auto" || r.autoActions.length).map((m) => <Button key={m} size="sm" variant={r.mode === m ? "default" : "outline"} className="h-7" disabled={set.isPending || r.mode === m} onClick={() => pick(r, m)}>{MODE[m].label}</Button>)}</div>}
            </li>
          )
        })}</ul>
      </Section>
      {asking && (
        <Dialog open onOpenChange={(v) => !v && setAsking(null)}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader><DialogTitle>Switch {asking.rule.key} to {MODE[asking.mode].label}?</DialogTitle><DialogDescription>{asking.mode === "auto" ? "Automatic actions affect real people, so a second person approves this with their PIN." : "The lead approves this with their PIN before it changes."}</DialogDescription></DialogHeader>
            <Field label="Why" htmlFor="rule-why"><Textarea id="rule-why" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. 7 days in watch-only with no false alarms" /></Field>
            <DialogFooter><Button variant="outline" onClick={() => setAsking(null)}>Cancel</Button><Button disabled={text.trim().length < 5 || set.isPending} onClick={() => set.mutate({ id: asking.rule.id, mode: asking.mode, reason: text, direct: false })}>Ask for approval</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      {declining?.pending && (
        <Dialog open onOpenChange={(v) => !v && setDeclining(null)}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader><DialogTitle>Decline the change to {declining.key}?</DialogTitle><DialogDescription>{firstName(declining.pending.by)} sees your reason.</DialogDescription></DialogHeader>
            <Field label="Why" htmlFor="rule-no"><Textarea id="rule-no" rows={3} value={text} onChange={(e) => setText(e.target.value)} /></Field>
            <DialogFooter><Button variant="outline" onClick={() => setDeclining(null)}>Cancel</Button><Button variant="destructive" disabled={text.trim().length < 5 || decide.isPending} onClick={() => decide.mutate({ id: declining.id, approve: false, note: text })}>Decline with PIN</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}

function Blocking() {
  const qc = useQueryClient()
  const { can } = useSession()
  const withStepUp = useStepUp()
  const q = useQuery({ queryKey: ["rules"], queryFn: () => pulse.rules() })
  const [list, setList] = useState<{ cidr: string; label: string }[] | null>(null)
  const [hours, setHours] = useState<string | null>(null)
  const [locks, setLocks] = useState<string | null>(null)
  const [reason, setReason] = useState("")
  const refresh = () => { void qc.invalidateQueries({ queryKey: ["rules"] }); void qc.invalidateQueries({ queryKey: ["overview"] }) }
  const save = useMutation({ mutationFn: () => withStepUp(() => pulse.savePolicy({ ...(list ? { allowlist: list } : {}), ...(hours ? { maxBlockHours: Number(hours) } : {}), ...(locks ? { maxAccountLocks: Number(locks) } : {}) }, reason), "Change the automatic blocking policy"), onSuccess: () => { toast.success("Policy saved"); setList(null); setHours(null); setLocks(null); setReason(""); refresh() }, onError: (e) => { if (!isStepUpError(e)) toast.error(errorMessage(e)) } })
  const kill = useMutation({ mutationFn: (on: boolean) => withStepUp(() => pulse.setKillSwitch(on, reason || (on ? "Pausing automatic blocking" : "Resuming automatic blocking")), on ? "Turn off automatic blocking" : "Turn automatic blocking back on"), onSuccess: (_, on) => { toast.success(on ? "Automatic blocking is OFF. Alerts continue." : "Automatic blocking is back on"); refresh() }, onError: (e) => { if (!isStepUpError(e)) toast.error(errorMessage(e)) } })
  if (q.error) return <ErrorState error={q.error} />
  if (!q.data) return <LoadingRows />
  const p = q.data.policy
  const lead = can(P.POLICY)
  const allow = list ?? p.allowlist
  const dirty = list !== null || hours !== null || locks !== null
  return (
    <>
      <Section title={<span className="flex items-center gap-2"><Power className="size-4" /> Kill switch</span>} description="Stops every automatic action at once. Alerts keep coming.">
        <div className="flex flex-wrap items-center gap-3 p-5">
          <ToneBadge tone={p.killSwitch ? "warn" : "good"}>{p.killSwitch ? "Automatic blocking is OFF" : "Automatic blocking is on"}</ToneBadge>
          {lead && <Button variant={p.killSwitch ? "default" : "destructive"} disabled={kill.isPending} onClick={() => kill.mutate(!p.killSwitch)}><KeyRound /> {p.killSwitch ? "Turn back on" : "Turn off automatic blocking"}</Button>}
          {!lead && <p className="text-xs text-muted-foreground">Only the lead can change this.</p>}
        </div>
      </Section>
      <Section title="Limits on automatic actions">
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <Field label="Longest automatic block (hours, max 24)" htmlFor="po-h"><Input id="po-h" inputMode="numeric" disabled={!lead} value={hours ?? String(p.maxBlockHours)} onChange={(e) => setHours(e.target.value.replace(/\D/g, ""))} /></Field>
          <Field label="Most accounts one rule may lock in 10 minutes" htmlFor="po-l" hint="Beyond this, Pulse alerts instead of locking more"><Input id="po-l" inputMode="numeric" disabled={!lead} value={locks ?? String(p.maxAccountLocks)} onChange={(e) => setLocks(e.target.value.replace(/\D/g, ""))} /></Field>
        </div>
      </Section>
      <Section title="Never block (allowlist)" description="Office and internal addresses. Pulse alerts about them but never blocks them." actions={lead && <Button size="sm" variant="outline" onClick={() => setList([...allow, { cidr: "", label: "" }])}><Plus /> Add range</Button>}>
        <ul className="divide-y">{allow.map((a, i) => (
          <li key={i} className="flex items-center gap-3 px-5 py-2.5">
            {list && lead ? <><Input className="h-8 w-48 font-mono text-xs" value={a.cidr} onChange={(e) => setList(allow.map((x, j) => (j === i ? { ...x, cidr: e.target.value.trim() } : x)))} placeholder="154.160.24.0/29" aria-label="Range" /><Input className="h-8 flex-1" value={a.label} onChange={(e) => setList(allow.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} placeholder="Label" aria-label="Label" /><Button size="icon" variant="ghost" className="size-8" aria-label="Remove" onClick={() => setList(allow.filter((_, j) => j !== i))}><Trash2 /></Button></>
              : <><span className="w-48 font-mono text-xs">{a.cidr}</span><span className="flex-1 text-sm">{a.label}</span>{lead && <Button size="sm" variant="ghost" onClick={() => setList([...allow])}>Edit</Button>}</>}
          </li>
        ))}</ul>
      </Section>
      {dirty && lead && <section className="surface sticky bottom-4 flex flex-wrap items-end gap-3 p-4 shadow-lg"><div className="min-w-64 flex-1"><Field label="Why is it changing?" htmlFor="po-r"><Input id="po-r" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. New office internet line" /></Field></div><Button variant="ghost" onClick={() => { setList(null); setHours(null); setLocks(null) }}>Cancel</Button><Button disabled={save.isPending || reason.trim().length < 5} onClick={() => save.mutate()}><KeyRound /> Save with PIN</Button></section>}
      <p className="text-xs text-muted-foreground">Policy v{p.version} · changed by {nameOf(p.changedBy)} {rel(p.changedAt)}</p>
    </>
  )
}

function Deadlines() {
  const qc = useQueryClient()
  const { can } = useSession()
  const withStepUp = useStepUp()
  const q = useQuery({ queryKey: ["rules"], queryFn: () => pulse.rules() })
  const [sla, setSla] = useState<Record<Severity, number> | null>(null)
  const [reason, setReason] = useState("")
  const save = useMutation({ mutationFn: () => withStepUp(() => pulse.savePolicy({ sla: sla! }, reason), "Change fix deadlines"), onSuccess: () => { toast.success("Deadlines saved. New findings use them."); setSla(null); setReason(""); void qc.invalidateQueries({ queryKey: ["rules"] }) }, onError: (e) => { if (!isStepUpError(e)) toast.error(errorMessage(e)) } })
  if (!q.data) return q.error ? <ErrorState error={q.error} /> : <LoadingRows />
  const cur = sla ?? q.data.policy.sla
  const lead = can(P.POLICY)
  return (
    <Section title="How long each severity has to be fixed" description="Counted from when it was first found. Overdue findings go to the lead.">
      <div className="grid gap-4 p-5 sm:grid-cols-4">{(["critical", "high", "medium", "low"] as const).map((s) => <Field key={s} label={`${SEV[s].label} (days)`} htmlFor={`sla-${s}`}><Input id={`sla-${s}`} inputMode="numeric" disabled={!lead} value={cur[s]} onChange={(e) => setSla({ ...cur, [s]: Number(e.target.value.replace(/\D/g, "")) || 0 })} /></Field>)}</div>
      {sla && lead && <div className="flex flex-wrap items-end gap-3 border-t p-5"><div className="min-w-64 flex-1"><Field label="Why" htmlFor="sla-r"><Input id="sla-r" value={reason} onChange={(e) => setReason(e.target.value)} /></Field></div><Button variant="ghost" onClick={() => setSla(null)}>Cancel</Button><Button disabled={save.isPending || reason.trim().length < 5} onClick={() => save.mutate()}><KeyRound /> Save with PIN</Button></div>}
    </Section>
  )
}

function Pin() {
  const openPin = usePinFlow()
  // Closing the PIN pad part-way is fine: nothing to report.
  const run = (mode: "setup" | "change" | "reset") => openPin(mode).then(() => toast.success(mode === "setup" ? "Approval PIN created" : mode === "change" ? "PIN changed" : "PIN reset"), () => {})
  return (
    <Section title="Approval PIN" description="Asked for before big actions: accepting a risk, signing devices out, freezing payouts, changing policy.">
      <div className="flex flex-wrap gap-2 p-5"><Button onClick={() => void run("setup")}><KeyRound /> Create PIN</Button><Button variant="outline" onClick={() => void run("change")}>Change PIN</Button><Button variant="ghost" onClick={() => void run("reset")}>Forgot PIN</Button></div>
    </Section>
  )
}

function Audit() {
  const q = useQuery({ queryKey: ["audit"], queryFn: () => pulse.auditLog() })
  const [find, setFind] = useState("")
  if (!q.data) return q.error ? <ErrorState error={q.error} /> : <LoadingRows />
  const rows = q.data.filter((e) => !find || `${e.action} ${e.target} ${e.detail ?? ""} ${e.reason ?? ""} ${nameOf(e.actor)}`.toLowerCase().includes(find.toLowerCase()))
  return (
    <>
      <div className="flex flex-wrap items-center gap-2"><Input className="h-9 w-64" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search the log" aria-label="Search the log" /><Button size="sm" variant="outline" className="ml-auto" disabled={!rows.length} onClick={() => downloadCsv("ypf-pulse-audit", ["When", "Who", "Action", "Target", "Detail", "Reason", "Hash"], rows.map((e) => [e.at, nameOf(e.actor), e.action, e.target, e.detail ?? "", e.reason ?? "", e.hash]))}><Download /> Export CSV</Button></div>
      <Section title={`${rows.length} event${rows.length === 1 ? "" : "s"}`} description="Hash-chained: each entry is sealed to the one before it">
        {rows.length === 0 ? <p className="p-5 text-sm text-muted-foreground">Nothing recorded yet. Actions you take in Pulse appear here.</p> : <ul className="divide-y">{rows.slice(0, 200).map((e) => <li key={e.id} className="flex gap-3 px-5 py-3 text-sm"><div className="min-w-0 flex-1"><p><span className="font-medium">{nameOf(e.actor)}</span> · {e.action.replace(/^pulse\./, "").replace(/[._]/g, " ")} · <span className="text-muted-foreground">{e.target}</span></p>{e.detail && <p className="text-xs break-all text-muted-foreground">{e.detail}</p>}{e.reason && <p className="mt-1 rounded-lg bg-muted px-2.5 py-1 text-xs">“{e.reason}”</p>}</div><span className="shrink-0 text-xs text-muted-foreground">{when(e.at)}</span></li>)}</ul>}
      </Section>
    </>
  )
}
