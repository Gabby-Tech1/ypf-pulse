"use client"

/** Overview: is everything up, safe and paid for? The one screen to check each morning and when the phone buzzes. */
import Link from "next/link"
import { useQuery } from "@tanstack/react-query"
import { AlertTriangle, ArrowRight, CheckCircle2, Clock4, CreditCard, FileWarning, PhoneCall, Rocket, ShieldBan, Siren } from "lucide-react"
import { ErrorState, LoadingRows, ToneBadge } from "@/components/common"
import { LEVEL_TONE, rel, Section, SEV, StateDot, STATE, daysUntil } from "@/components/pulse/bits"
import { Button } from "@/components/ui/button"
import { pulse } from "@/lib/data"
import { firstName, nameOf } from "@/lib/mock/seed"
import { useSession } from "@/lib/session"
import { cn } from "@/lib/utils"
import { PersonName } from "@/components/person-avatar"

const greet = () => { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening" }

export default function Overview() {
  const { me } = useSession()
  const q = useQuery({ queryKey: ["overview"], queryFn: () => pulse.overview(), refetchInterval: 30_000 })
  if (q.error) return <ErrorState error={q.error} />
  if (!q.data) return <LoadingRows rows={6} />
  const d = q.data
  const down = d.services.filter((s) => s.state === "down")
  const slow = d.services.filter((s) => s.state === "degraded")
  const lowCredits = d.providers.filter((p) => p.f.level !== "ok")
  const headline = down.length ? { tone: "bad", text: `${down.map((s) => s.name).join(", ")} ${down.length > 1 ? "are" : "is"} down` } : slow.length || lowCredits.length || d.lateJobs.length ? { tone: "warn", text: "Everything is up, with a few things to watch" } : { tone: "good", text: "Everything is up and healthy" }
  return (
    <div className="space-y-5">
      <section className={cn("relative overflow-hidden rounded-2xl p-6 text-white sm:p-7", headline.tone === "bad" ? "bg-gradient-to-br from-[#7f1d1d] to-[#3b0a0a]" : headline.tone === "warn" ? "bg-gradient-to-br from-[#3b1561] to-[#1f0b35]" : "bg-gradient-to-br from-[#14532d] to-[#052e16]")}>
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-1.5">
            <p className="text-sm text-white/70">{greet()}, {me?.fullName.split(" ")[0]} · {new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}</p>
            <h1 className="flex items-center gap-3 text-[26px] leading-tight font-semibold tracking-tight">{headline.tone === "good" ? <CheckCircle2 className="size-7 text-emerald-300" /> : <AlertTriangle className={cn("size-7", headline.tone === "bad" ? "text-red-300" : "text-amber-300")} />}{headline.text}</h1>
            <p className="text-sm text-white/75">{d.services.filter((s) => s.state === "up").length} of {d.services.length} services up · {d.alerts.length} open alert{d.alerts.length === 1 ? "" : "s"} · risk level {d.riskLevel}{d.killSwitch && " · automatic blocking is OFF"}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {down.length > 0 && !d.statusPost && <Button asChild className="bg-white text-[#7f1d1d] hover:bg-white/90"><Link href="/status?new=1">Tell staff</Link></Button>}
            <Button asChild variant="outline" className="border-white/40 bg-white/10 text-white hover:bg-white/20"><Link href="/alerts"><Siren /> Alerts</Link></Button>
          </div>
        </div>
      </section>

      <Section title="Services" description="Checked every minute from outside YPF's network" actions={<Button asChild size="sm" variant="ghost"><Link href="/services">Status board <ArrowRight /></Link></Button>}>
        <ul className="grid gap-px bg-border sm:grid-cols-2 lg:grid-cols-5">
          {d.services.map((s) => (
            <li key={s.id} className="bg-card"><Link href={`/services/${s.id}`} className="flex items-center gap-2.5 px-4 py-3 text-sm hover:bg-muted/40">
              <StateDot state={s.state} />
              <span className="min-w-0 flex-1"><span className="block truncate font-medium">{s.name}</span><span className={cn("text-xs", s.state === "up" ? "text-muted-foreground" : "font-medium text-foreground")}>{s.state === "up" ? `${s.latencyMs.toLocaleString()} ms` : `${STATE[s.state].label} ${rel(s.since)}`}</span></span>
            </Link></li>
          ))}
        </ul>
      </Section>

      <div className="grid gap-4 lg:grid-cols-3">
        <Section title="Needs attention" description="Newest and most serious first" className="lg:col-span-2" actions={<Button asChild size="sm" variant="ghost"><Link href="/alerts">All alerts <ArrowRight /></Link></Button>}>
          {d.alerts.length === 0 ? <p className="px-5 py-8 text-center text-sm text-muted-foreground">Nothing open. Enjoy the quiet.</p> : (
            <ul className="divide-y">{d.alerts.slice(0, 6).map((a) => (
              <li key={a.id}><Link href={`/alerts/${a.id}`} className="flex items-start gap-3 px-5 py-3 hover:bg-muted/40">
                <span className={cn("mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg", a.kind === "health" ? "bg-sky-500/10 text-sky-600" : "bg-violet-500/10 text-violet-600")}>{a.kind === "health" ? <Siren className="size-4" /> : <ShieldBan className="size-4" />}</span>
                <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{a.title}</span><span className="text-xs text-muted-foreground">{rel(a.lastAt)}{a.status === "acknowledged" ? ` · ${firstName(a.ackBy)} is on it` : " · not acknowledged"}</span></span>
                <ToneBadge tone={SEV[a.severity].tone}>{SEV[a.severity].label}</ToneBadge>
              </Link></li>
            ))}</ul>
          )}
        </Section>
        <Section title={<span className="flex items-center gap-2"><PhoneCall className="size-4" /> On call this week</span>}>
          <div className="space-y-3 p-5 text-sm">
            <div><p className="text-xs text-muted-foreground">Primary</p><PersonName id={d.oncall.primary} name={nameOf(d.oncall.primary)} size="sm" className="text-base font-semibold" /></div>
            <div><p className="text-xs text-muted-foreground">Backup</p><PersonName id={d.oncall.backup} name={nameOf(d.oncall.backup)} className="font-medium" /></div>
            <p className="text-xs text-muted-foreground">Critical alerts go by SMS and email. No acknowledgement in 15 minutes → the backup, then the lead.</p>
            <Button asChild size="sm" variant="outline" className="w-full"><Link href="/oncall">Rota and runbooks</Link></Button>
          </div>
        </Section>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Tile href="/credits" icon={CreditCard} title="Credits & quotas" ok={lowCredits.length === 0} lines={d.providers.filter((p) => p.kind !== "ai").slice(0, 4).map((p) => [p.name.replace(" (SMTP relay)", ""), p.mode === "balance" && Number.isFinite(p.f.daysLeft) && p.kind !== "paystack" ? `${Math.floor(p.f.daysLeft)} days left` : p.f.used !== null && p.f.used !== undefined && p.mode !== "balance" ? `${Math.round(p.f.used * 100)}% used` : p.f.level === "warn" ? "below next payroll" : "ok", p.f.level])} />
        <Tile href="/jobs" icon={Clock4} title="Jobs & backups" ok={d.lateJobs.length === 0} lines={d.lateJobs.length ? d.lateJobs.map((h) => [h.name, `late · last ${rel(h.lastAt)}`, "critical"]) : [["All scheduled jobs", "ran on time", "ok"]]} />
        <Tile href="/findings" icon={FileWarning} title="Findings" ok={d.findings.critical === 0 && d.findings.overdue === 0} lines={[["Critical", String(d.findings.critical), d.findings.critical ? "critical" : "ok"], ["High", String(d.findings.high), d.findings.high ? "warn" : "ok"], ["Overdue", String(d.findings.overdue), d.findings.overdue ? "warn" : "ok"], ["Yours", String(d.findings.mine), "ok"]]} />
        <Tile href="/credits#expiries" icon={Clock4} title="Expiring this week" ok={d.expiringSoon.length === 0} lines={d.expiringSoon.length ? d.expiringSoon.map((x) => [x.name, `${daysUntil(x.expiresAt)} days`, daysUntil(x.expiresAt) <= 3 ? "critical" : "warn"]) : [["Nothing", "in the next 7 days", "ok"]]} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title={<span className="flex items-center gap-2"><Rocket className="size-4" /> Latest releases</span>} actions={<Button asChild size="sm" variant="ghost"><Link href="/releases">Releases & errors <ArrowRight /></Link></Button>}>
          <ul className="divide-y text-sm">{d.deploys.map((x) => <li key={x.id} className="flex items-center gap-3 px-5 py-2.5"><span className="w-16 text-xs font-medium">{x.app}</span><span className="min-w-0 flex-1 truncate">{x.note}</span><span className="text-xs text-muted-foreground">{firstName(x.actor)} · {rel(x.at)}</span></li>)}</ul>
        </Section>
        <Section title={<span className="flex items-center gap-2"><ShieldBan className="size-4" /> Attacks</span>} actions={<Button asChild size="sm" variant="ghost"><Link href="/blocks">Blocks <ArrowRight /></Link></Button>}>
          <div className="grid grid-cols-2 gap-4 p-5">
            <div><p className="text-3xl font-semibold tabular-nums">{d.blocked24h.toLocaleString()}</p><p className="text-xs text-muted-foreground">attack attempts in the last 24 h</p></div>
            <div><p className="text-3xl font-semibold tabular-nums">{d.activeBlocks}</p><p className="text-xs text-muted-foreground">active block{d.activeBlocks === 1 ? "" : "s"} (all expire by themselves)</p></div>
            {d.killSwitch && <p className="col-span-2 rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">The kill switch is on: alerts still arrive, but nothing is blocked automatically.</p>}
          </div>
        </Section>
      </div>
    </div>
  )
}

function Tile({ href, icon: Icon, title, ok, lines }: { href: string; icon: typeof Clock4; title: string; ok: boolean; lines: [string, string, "ok" | "warn" | "critical"][] }) {
  return (
    <Link href={href} className="surface group flex flex-col gap-3 p-5 transition hover:-translate-y-px hover:shadow-md">
      <div className="flex items-center gap-2"><Icon className="size-4 text-muted-foreground" /><p className="flex-1 text-sm font-semibold">{title}</p>{ok ? <CheckCircle2 className="size-4 text-emerald-500" /> : <AlertTriangle className="size-4 text-amber-500" />}</div>
      <ul className="space-y-1.5 text-sm">{lines.map(([a, b, l], i) => <li key={i} className="flex items-center justify-between gap-2"><span className="min-w-0 truncate text-muted-foreground">{a}</span><ToneBadge tone={LEVEL_TONE[l]} dot={false}>{b}</ToneBadge></li>)}</ul>
    </Link>
  )
}
