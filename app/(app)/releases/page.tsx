"use client"

/** Releases & errors: what went out, and whether errors or speed changed after it. */
import { Fragment, useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { KeyRound, Rocket, TrendingDown, TrendingUp } from "lucide-react"
import { ErrorState, LoadingRows, PageHeader, ToneBadge } from "@/components/common"
import { ChartTip, rel, Section } from "@/components/pulse/bits"
import { DeployHooksDialog } from "@/components/pulse/deploy-hooks"
import { Button } from "@/components/ui/button"
import { pulse, runAdmin } from "@/lib/data"
import { P } from "@/lib/permissions"
import { useSession } from "@/lib/session"
import { nameOf } from "@/lib/mock/seed"
import type { Deploy, Service } from "@/lib/pulse/types"
import { cn } from "@/lib/utils"

export default function ReleasesPage() {
  const q = useQuery({ queryKey: ["releases"], queryFn: () => pulse.releases() })
  const { can } = useSession()
  const [hooks, setHooks] = useState(false)
  const [app, setApp] = useState<Service["app"] | "all">("all")
  const data = q.data
  const spikes = useMemo(() => (data?.errors ?? []).map((e) => { const last = e.hourly.at(-1) ?? 0; const before = e.hourly.slice(-25, -1).reduce((a, b) => a + b, 0) / 24; return { app: e.app, last, before, spike: last > Math.max(3 * before, 8) } }), [data])
  if (q.error) return <ErrorState error={q.error} />
  if (!data) return <LoadingRows rows={8} />
  const apps = data.errors.map((e) => e.app)
  const shown = app === "all" ? data.errors : data.errors.filter((e) => e.app === app)
  const max = Math.max(1, ...shown.flatMap((e) => e.hourly))
  const deploys = data.deploys.filter((d) => Date.now() - Date.parse(d.at) < 48 * 3_600_000 && (app === "all" || d.app === app))
  return (
    <>
      <PageHeader title="Releases & errors" description="Every release is recorded from CI and marked on the error chart, so &ldquo;it broke at 3 pm&rdquo; points to the 2:55 pm release." actions={runAdmin && can(P.HEALTH_MANAGE) && can(P.FINDINGS_ALL) && <Button variant="outline" onClick={() => setHooks(true)}><KeyRound /> CI deploy hooks</Button>} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {spikes.map((s) => <button key={s.app} onClick={() => setApp(app === s.app ? "all" : s.app)} className={cn("surface p-4 text-left transition", app === s.app && "ring-2 ring-primary", s.spike && "ring-1 ring-red-500/50")}><p className="text-xs text-muted-foreground">{s.app}</p><p className="flex items-center gap-1.5 text-xl font-semibold tabular-nums">{s.last}{s.last > s.before + 0.5 ? <TrendingUp className={cn("size-4", s.spike ? "text-red-500" : "text-amber-500")} /> : <TrendingDown className="size-4 text-emerald-500" />}</p><p className="text-[11px] text-muted-foreground">failed checks last hour · usual {s.before.toFixed(1)}</p></button>)}
      </div>
      <Section title={`Errors per hour, last 48 hours${app === "all" ? "" : ` · ${app}`}`} description="Failed checks Pulse saw each hour (not an error tracker). Purple lines are releases.">
        <div className="p-5">
          <ErrorsChart series={shown} colorOf={(app) => `var(--viz-${(apps.indexOf(app) % 6) + 1})`} max={max} deploys={deploys} />
          <div className="mt-1 flex justify-between text-[11px] text-muted-foreground"><span>48 h ago</span><span>now</span></div>
          <ul className="mt-3 flex flex-wrap gap-3 text-xs">{shown.map((e) => <li key={e.app} className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: `var(--viz-${(apps.indexOf(e.app) % 6) + 1})` }} />{e.app}</li>)}<li className="flex items-center gap-1.5"><span className="h-0 w-3.5 border-t-2 border-dashed border-[#8b3fd1]" />Release</li></ul>
        </div>
      </Section>
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title={<span className="flex items-center gap-2"><Rocket className="size-4" /> Release log</span>}>
          <ul className="divide-y text-sm">{data.deploys.filter((d) => app === "all" || d.app === app).map((d) => (
            <li key={d.id} className="flex items-start gap-3 px-5 py-3"><span className="w-16 text-xs font-medium">{d.app}</span><span className="min-w-0 flex-1"><span className="block">{d.note}</span><span className="font-mono text-[11px] text-muted-foreground">{d.version}</span>{d.health && <Verdict h={d.health} />}</span><span className="text-right text-xs text-muted-foreground">{nameOf(d.actor)}<span className="block">{rel(d.at)}</span></span></li>
          ))}</ul>
        </Section>
        <Section title="Slowest services" description="Response time (95th percentile of Pulse's own checks) this week vs. last week">
          <ul className="divide-y text-sm">{data.slow.filter((s) => app === "all" || s.app === app).map((s, i) => { const ch = ((s.p95 - s.prev) / s.prev) * 100; return (
            <li key={i} className="flex items-center gap-3 px-5 py-3"><span className="w-16 text-xs font-medium">{s.app}</span><span className="min-w-0 flex-1 truncate font-mono text-xs">{s.route}</span><span className="tabular-nums">{s.p95.toLocaleString()} ms</span><ToneBadge tone={ch > 50 ? "bad" : ch > 10 ? "warn" : ch < -10 ? "good" : "muted"} dot={false}>{ch > 0 ? "+" : ""}{Math.round(ch)}%</ToneBadge></li>
          ) })}</ul>
        </Section>
      </div>
      {data.timeline && data.timeline.length > 0 && (
        <Section title="What changed" description="Releases, outages and maintenance together. An outage that starts within an hour of a release of the same app is flagged.">
          <ul className="divide-y text-sm">{data.timeline.map((t, i) => (
            <li key={i} className="flex items-start gap-3 px-5 py-3"><span className="w-20 text-xs font-medium capitalize">{t.kind}</span><span className="min-w-0 flex-1"><span className="block">{t.title}</span><span className="text-xs text-muted-foreground">{t.detail}</span></span>{t.suspect && <ToneBadge tone="bad" dot={false}>After a release</ToneBadge>}<span className="text-xs text-muted-foreground">{rel(t.at)}</span></li>
          ))}</ul>
        </Section>
      )}
      {hooks && runAdmin && <DeployHooksDialog admin={runAdmin} onClose={() => setHooks(false)} />}
    </>
  )
}

const VERDICT = { better: { text: "Faster / steadier after", tone: "good" }, worse: { text: "Worse after", tone: "bad" }, same: { text: "No change", tone: "muted" }, too_soon: { text: "Too soon to tell", tone: "muted" } } as const
function Verdict({ h }: { h: NonNullable<Deploy["health"]> }) {
  const v = VERDICT[h.verdict]
  return <span className="mt-1 flex flex-wrap items-center gap-1.5"><ToneBadge tone={v.tone} dot={false}>{v.text}</ToneBadge><span className="text-[11px] text-muted-foreground">hour before: {h.before.failed} failed, {h.before.p95 ?? "—"} ms · after: {h.after.failed} failed, {h.after.p95 ?? "—"} ms</span></span>
}

const hourLabel = (i: number) => { const d = new Date(Date.now() - (47 - i) * 3_600_000); d.setMinutes(0, 0, 0); const end = new Date(d.getTime() + 3_600_000); return i === 47 ? `Last hour (since ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })})` : `${d.toLocaleDateString("en-GB", { weekday: "short" })} ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}–${end.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}` }

/** Errors per hour for each app, with releases marked. Hover (or focus and use the arrow keys) for that hour's numbers. */
function ErrorsChart({ series, colorOf, max, deploys }: { series: { app: Service["app"]; hourly: number[] }[]; colorOf: (app: Service["app"]) => string; max: number; deploys: { id: string; app: Service["app"]; version: string; at: string; actor: string }[] }) {
  const [i, setI] = useState<number | null>(null)
  const n = 48
  const fx = (k: number) => k / (n - 1)
  const deployHour = (iso: string) => Math.min(n - 1, Math.max(0, Math.round(n - 1 - (Date.now() - Date.parse(iso)) / 3_600_000)))
  const move = (e: React.PointerEvent<HTMLDivElement>) => { const r = e.currentTarget.getBoundingClientRect(); setI(Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * (n - 1))) }
  const key = (e: React.KeyboardEvent<HTMLDivElement>) => { if (e.key === "ArrowLeft") { e.preventDefault(); setI((v) => Math.max(0, (v ?? n) - 1)) } if (e.key === "ArrowRight") { e.preventDefault(); setI((v) => Math.min(n - 1, (v ?? -1) + 1)) } if (e.key === "Escape") setI(null) }
  const at = i === null ? [] : deploys.filter((d) => deployHour(d.at) === i)
  const rows = i === null ? [] : [...series].map((e) => ({ app: e.app, v: e.hourly[i] ?? 0 })).sort((a, b) => b.v - a.v)
  return (
    <div className="relative h-44 cursor-crosshair rounded outline-none focus-visible:ring-2 focus-visible:ring-ring/50" tabIndex={0} onPointerMove={move} onPointerLeave={() => setI(null)} onKeyDown={key} onBlur={() => setI(null)} role="img" aria-label="Errors per hour for the last 48 hours, with releases marked. Focus and use the arrow keys to read each hour.">
      <svg viewBox="0 0 480 140" className="block size-full" preserveAspectRatio="none" aria-hidden>
        {[0.25, 0.5, 0.75].map((y) => <line key={y} x1={0} x2={480} y1={130 * y} y2={130 * y} stroke="var(--viz-grid)" strokeWidth={1} vectorEffect="non-scaling-stroke" />)}
        {deploys.map((d) => { const x = fx(deployHour(d.at)) * 480; return <line key={d.id} x1={x} x2={x} y1={0} y2={130} stroke="#8b3fd1" strokeDasharray="3 3" strokeWidth={1.5} vectorEffect="non-scaling-stroke" /> })}
        {series.map((e) => <polyline key={e.app} points={e.hourly.map((v, k) => `${fx(k) * 480},${130 - (v / max) * 120}`).join(" ")} fill="none" stroke={colorOf(e.app)} strokeWidth={2} vectorEffect="non-scaling-stroke" strokeOpacity={i === null ? 1 : 0.9} />)}
      </svg>
      {i !== null && <>
        <span className="pointer-events-none absolute inset-y-0 w-px bg-foreground/40" style={{ left: `${fx(i) * 100}%` }} />
        {series.map((e) => <span key={e.app} className="pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background" style={{ left: `${fx(i) * 100}%`, top: `${((130 - ((e.hourly[i] ?? 0) / max) * 120) / 140) * 100}%`, background: colorOf(e.app) }} />)}
        <ChartTip x={fx(i)} top={4} inside>
          <span className="mb-1 block text-[10px] text-muted-foreground">{hourLabel(i)}</span>
          <span className="grid grid-cols-[auto_1fr_auto] items-center gap-x-2 gap-y-0.5">
            {rows.map((r) => <Fragment key={r.app}><span className="size-2 rounded-sm" style={{ background: colorOf(r.app) }} /><span>{r.app}</span><span className="text-right font-medium tabular-nums">{r.v} error{r.v === 1 ? "" : "s"}</span></Fragment>)}
          </span>
          {at.map((d) => <span key={d.id} className="mt-1 block border-t pt-1 text-[10px] text-[#8b3fd1]">Release: {d.app} {d.version} at {new Date(d.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })} ({nameOf(d.actor)})</span>)}
        </ChartTip>
      </>}
    </div>
  )
}
