"use client"

/** Credits, quotas and renewals: warn before things run out or expire. */
import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { AlertTriangle, CalendarPlus, Cloud, CreditCard, HardDrive, Mail, MessageSquare, Plus, Sparkles, Wallet } from "lucide-react"
import { toast } from "sonner"
import { ErrorState, LoadingRows, Meter, PageHeader, ToneBadge } from "@/components/common"
import { Field } from "@/components/kit/detail"
import { dayLabel, daysUntil, LEVEL_TONE, rel, Section, Spark } from "@/components/pulse/bits"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { pulse } from "@/lib/data"
import { errorMessage } from "@/lib/api-error"
import { isTechnical } from "@/lib/permissions"
import { DEMO_USERS, firstName, nameOf } from "@/lib/mock/seed"
import type { Expiry, Provider } from "@/lib/pulse/types"
import { cn } from "@/lib/utils"

type P = Provider & { f: { avg: number; daysLeft: number; used: number | null; projected?: number | null; level: "ok" | "warn" | "critical" } }
const ICON: Record<Provider["kind"], typeof Mail> = { sms: MessageSquare, email: Mail, paystack: Wallet, ai: Sparkles, storage: HardDrive, cloud: Cloud }
const num = (n: number, unit: string) => (unit === "GHS" ? `GHS ${n.toLocaleString("en-GB", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}` : `${n.toLocaleString("en-GB", { maximumFractionDigits: 1 })} ${unit}`)
const KIND_LABEL: Record<Expiry["kind"], string> = { domain: "Domain", certificate: "Certificate", api_key: "API key", oauth_token: "Connection", contract: "Contract" }

export default function CreditsPage() {
  const q = useQuery({ queryKey: ["credits"], queryFn: () => pulse.credits(), refetchInterval: 60_000 })
  const [topup, setTopup] = useState<P | null>(null)
  const [ask, setAsk] = useState<P | null>(null)
  const [adding, setAdding] = useState(false)
  if (q.error) return <ErrorState error={q.error} />
  if (!q.data) return <LoadingRows rows={8} />
  const providers = q.data.providers as P[]
  const warn = providers.filter((p) => p.f.level !== "ok")
  return (
    <>
      <PageHeader title="Credits & renewals" description="SMS, email, Paystack, AI spend, storage and cost, with a forecast of when each runs out, plus everything that expires." />
      {warn.length > 0 && <div className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm"><AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-600" /><p><strong>{warn.length} to watch:</strong> {warn.map((p) => p.name).join(", ")}.</p></div>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {providers.map((p) => <ProviderCard key={p.id} p={p} onTopup={() => setTopup(p)} onAsk={() => setAsk(p)} />)}
      </div>
      <Expiries list={q.data.expiries} onAdd={() => setAdding(true)} />
      {topup && <Topup p={topup} onClose={() => setTopup(null)} />}
      {ask && <AskFinance p={ask} onClose={() => setAsk(null)} />}
      {adding && <AddExpiry onClose={() => setAdding(false)} />}
    </>
  )
}

function ProviderCard({ p, onTopup, onAsk }: { p: P; onTopup: () => void; onAsk: () => void }) {
  const Icon = ICON[p.kind]
  const headline = p.mode === "balance" ? num(p.balance, p.unit) : p.mode === "quota" ? `${p.balance.toLocaleString()} of ${p.limit?.toLocaleString()}` : `${num(p.balance, p.unit)}${p.limit ? ` of ${num(p.limit, p.unit)}` : ""}`
  const sub = p.mode === "balance"
    ? p.kind === "paystack" ? `Next payroll: ${String(p.extra["Next payroll"] ?? "").split(" · ")[1] ?? ""}` : Number.isFinite(p.f.daysLeft) ? `About ${Math.floor(p.f.daysLeft)} days left at ${Math.round(p.f.avg).toLocaleString()} a day` : "Not being used"
    : p.mode === "quota" ? `${Math.round((p.f.used ?? 0) * 100)}% of today's quota` : p.kind === "storage" ? `About ${Math.floor(p.f.daysLeft)} days until full at ${p.f.avg.toFixed(1)} GB a day` : `Month-end forecast ${num(Math.round(p.f.projected ?? 0), p.unit)}`
  const levelText = p.f.level === "ok" ? "OK" : p.f.level === "warn" ? "Watch" : "Act now"
  return (
    <section className={cn("surface flex flex-col gap-3 p-5", p.f.level === "critical" && "ring-1 ring-red-500/40", p.f.level === "warn" && "ring-1 ring-amber-500/40")}>
      <div className="flex items-center gap-2"><span className="flex size-8 items-center justify-center rounded-lg bg-muted"><Icon className="size-4" /></span><p className="min-w-0 flex-1 truncate text-sm font-semibold">{p.name}</p><ToneBadge tone={LEVEL_TONE[p.f.level]}>{levelText}</ToneBadge></div>
      <div><p className="text-2xl font-semibold tabular-nums">{headline}</p><p className="text-xs text-muted-foreground">{sub}</p></div>
      {p.limit !== null && <Meter percent={(p.balance / p.limit) * 100} />}
      <div><Spark values={p.dailyUse} height={32} label={dayLabel(p.dailyUse.length)} format={(v) => (v === null ? "No data" : `${num(v, p.unit)} used`)} name={`${p.name}: use per day, last 14 days`} /><p className="text-[11px] text-muted-foreground">Use per day, last 14 days</p></div>
      <dl className="space-y-1 text-xs">{Object.entries(p.extra).map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt className="text-muted-foreground">{k}</dt><dd className="text-right">{v}</dd></div>)}</dl>
      <p className="text-[11px] text-muted-foreground">{p.hasApi ? `Read from the provider ${rel(p.readAt)}` : "Estimated from top-ups and sends (no balance API)"}</p>
      {(p.kind === "sms" || p.kind === "paystack") && (
        <div className="mt-auto flex gap-2 border-t pt-3"><Button size="sm" variant="outline" onClick={onTopup}><Plus /> Record top-up</Button><Button size="sm" variant="ghost" onClick={onAsk}><CreditCard /> Ask Finance</Button></div>
      )}
      {p.topups[0] && <p className="text-[11px] text-muted-foreground">Last top-up: {p.topups[0].units.toLocaleString()} {p.unit} ({p.topups[0].amount}) by {firstName(p.topups[0].by)} {rel(p.topups[0].at)}</p>}
    </section>
  )
}

function Expiries({ list, onAdd }: { list: Expiry[]; onAdd: () => void }) {
  const qc = useQueryClient()
  const [renewing, setRenewing] = useState<string | null>(null)
  const [date, setDate] = useState("")
  const renew = useMutation({ mutationFn: (id: string) => pulse.renewExpiry(id, date), onSuccess: () => { toast.success("Renewal recorded"); setRenewing(null); setDate(""); void qc.invalidateQueries({ queryKey: ["credits"] }) }, onError: (e) => toast.error(errorMessage(e)) })
  return (
    <Section id="expiries" title="Expiry calendar" description="Warnings at 30, 7 and 1 days before" actions={<Button size="sm" variant="outline" onClick={onAdd}><CalendarPlus /> Add a date</Button>}>
      <ul className="divide-y">{list.map((x) => {
        const n = daysUntil(x.expiresAt)
        const tone = n <= 7 ? "bad" : n <= 30 ? "warn" : "good"
        return (
          <li key={x.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
            <span className={cn("w-16 text-center text-lg font-semibold tabular-nums", tone === "bad" ? "text-red-600" : tone === "warn" ? "text-amber-600" : "text-muted-foreground")}>{n}<span className="block text-[10px] font-normal text-muted-foreground">days</span></span>
            <span className="min-w-0 flex-1"><span className="block font-medium">{x.name}</span><span className="text-xs text-muted-foreground">{KIND_LABEL[x.kind]} · {nameOf(x.owner)} · {new Date(x.expiresAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}{x.source === "auto" ? " · checked automatically" : ""}{x.note && ` · ${x.note}`}</span></span>
            {x.link && <Button asChild size="sm" variant="ghost"><a href={x.link} target="_blank" rel="noreferrer">Open</a></Button>}
            {renewing === x.id ? (
              <span className="flex items-center gap-2"><Input type="date" className="h-8 w-40" value={date} onChange={(e) => setDate(e.target.value)} aria-label="New expiry date" /><Button size="sm" disabled={renew.isPending} onClick={() => renew.mutate(x.id)}>Save</Button><Button size="sm" variant="ghost" onClick={() => setRenewing(null)}>Cancel</Button></span>
            ) : <Button size="sm" variant="outline" onClick={() => setRenewing(x.id)}>Renewed</Button>}
          </li>
        )
      })}</ul>
    </Section>
  )
}

function Topup({ p, onClose }: { p: P; onClose: () => void }) {
  const qc = useQueryClient()
  const [units, setUnits] = useState("")
  const [amount, setAmount] = useState("")
  const go = useMutation({ mutationFn: () => pulse.recordTopup(p.id, Number(units), amount ? `GHS ${amount}` : ""), onSuccess: () => { toast.success("Top-up recorded"); void qc.invalidateQueries(); onClose() }, onError: (e) => toast.error(errorMessage(e)) })
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader><DialogTitle>Record a top-up · {p.name}</DialogTitle><DialogDescription>Use this after buying credit, so the forecast stays right.</DialogDescription></DialogHeader>
        <div className="grid grid-cols-2 gap-3"><Field label={`Added (${p.unit})`} htmlFor="tu-u"><Input id="tu-u" inputMode="numeric" value={units} onChange={(e) => setUnits(e.target.value.replace(/[^\d.]/g, ""))} /></Field><Field label="Paid (GHS)" htmlFor="tu-a"><Input id="tu-a" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field></div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={go.isPending} onClick={() => go.mutate()}>Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function AskFinance({ p, onClose }: { p: P; onClose: () => void }) {
  const qc = useQueryClient()
  const suggested = p.kind === "sms" ? "600.00" : "80000.00"
  const [amount, setAmount] = useState(suggested)
  const go = useMutation({ mutationFn: () => pulse.requestTopup(p.id, amount), onSuccess: (ref) => { toast.success(`Spend request ${ref} sent to Finance`); void qc.invalidateQueries({ queryKey: ["credits"] }); onClose() }, onError: (e) => toast.error(errorMessage(e)) })
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader><DialogTitle>Ask Finance to top up</DialogTitle><DialogDescription>Creates a spend request in YPF Finance with today&apos;s forecast attached. It follows Finance&apos;s normal approval; Pulse never pays for anything.</DialogDescription></DialogHeader>
        <Field label="Amount (GHS)" htmlFor="af-a" hint={p.kind === "sms" ? "GHS 600 buys about 6,000 messages, around 3–4 weeks." : "Enough to cover the next payroll and supplier run."}><Input id="af-a" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={go.isPending} onClick={() => go.mutate()}>Send to Finance</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function AddExpiry({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient()
  const [kind, setKind] = useState<Expiry["kind"]>("api_key")
  const [name, setName] = useState("")
  const [date, setDate] = useState("")
  const [owner, setOwner] = useState("u-yawb")
  const go = useMutation({ mutationFn: () => pulse.addExpiry({ kind, name, owner, expiresAt: date, note: "" }), onSuccess: () => { toast.success("Added to the calendar"); void qc.invalidateQueries({ queryKey: ["credits"] }); onClose() }, onError: (e) => toast.error(errorMessage(e)) })
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Add an expiry date</DialogTitle><DialogDescription>Keys to rotate, contracts, anything Pulse can&apos;t read by itself.</DialogDescription></DialogHeader>
        <div className="space-y-3">
          <Field label="What" htmlFor="ae-k"><Select value={kind} onValueChange={(v) => setKind(v as Expiry["kind"])}><SelectTrigger id="ae-k" className="w-full"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(KIND_LABEL).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent></Select></Field>
          <Field label="Name" htmlFor="ae-n"><Input id="ae-n" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. SMTP relay password (rotate by)" /></Field>
          <div className="grid grid-cols-2 gap-3"><Field label="Date" htmlFor="ae-d"><Input id="ae-d" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field><Field label="Owner" htmlFor="ae-o"><Select value={owner} onValueChange={setOwner}><SelectTrigger id="ae-o" className="w-full"><SelectValue /></SelectTrigger><SelectContent>{DEMO_USERS.filter((u) => isTechnical(u.roles)).map((u) => <SelectItem key={u.constituentId} value={u.constituentId}>{u.fullName}</SelectItem>)}</SelectContent></Select></Field></div>
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={go.isPending} onClick={() => go.mutate()}>Add</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
