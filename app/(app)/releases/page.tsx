"use client"

/** Releases & errors: what went out, and whether errors or speed changed after it. */
import { useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Rocket, TrendingDown, TrendingUp } from "lucide-react"
import { ErrorState, LoadingRows, PageHeader, ToneBadge } from "@/components/common"
import { rel, Section, when } from "@/components/pulse/bits"
import { pulse } from "@/lib/data"
import { nameOf } from "@/lib/mock/seed"
import type { Service } from "@/lib/pulse/types"
import { cn } from "@/lib/utils"

export default function ReleasesPage() {
  const q = useQuery({ queryKey: ["releases"], queryFn: () => pulse.releases() })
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
      <PageHeader title="Releases & errors" description="Every release is recorded from CI and marked on the error chart, so &ldquo;it broke at 3 pm&rdquo; points to the 2:55 pm release." />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {spikes.map((s) => <button key={s.app} onClick={() => setApp(app === s.app ? "all" : s.app)} className={cn("surface p-4 text-left transition", app === s.app && "ring-2 ring-primary", s.spike && "ring-1 ring-red-500/50")}><p className="text-xs text-muted-foreground">{s.app}</p><p className="flex items-center gap-1.5 text-xl font-semibold tabular-nums">{s.last}{s.spike ? <TrendingUp className="size-4 text-red-500" /> : <TrendingDown className="size-4 text-emerald-500" />}</p><p className="text-[11px] text-muted-foreground">errors last hour · usual {s.before.toFixed(1)}</p></button>)}
      </div>
      <Section title={`Errors per hour, last 48 hours${app === "all" ? "" : ` · ${app}`}`} description="From Sentry. Purple lines are releases.">
        <div className="p-5">
          <svg viewBox="0 0 480 140" className="h-44 w-full" preserveAspectRatio="none" role="img" aria-label="Errors per hour with releases marked">
            {[0.25, 0.5, 0.75].map((y) => <line key={y} x1={0} x2={480} y1={130 * y} y2={130 * y} stroke="var(--viz-grid)" strokeWidth={1} vectorEffect="non-scaling-stroke" />)}
            {deploys.map((d) => { const hoursAgo = (Date.now() - Date.parse(d.at)) / 3_600_000; const x = 480 - (hoursAgo / 48) * 480; return <line key={d.id} x1={x} x2={x} y1={0} y2={130} stroke="#8b3fd1" strokeDasharray="3 3" strokeWidth={1.5} vectorEffect="non-scaling-stroke"><title>{d.app} {d.version} · {when(d.at)}</title></line> })}
            {shown.map((e, k) => { const pts = e.hourly.map((v, i) => `${(i / 47) * 480},${130 - (v / max) * 120}`).join(" "); return <polyline key={e.app} points={pts} fill="none" stroke={`var(--viz-${(apps.indexOf(e.app) % 6) + 1})`} strokeWidth={2} vectorEffect="non-scaling-stroke"><title>{e.app}</title></polyline> })}
          </svg>
          <div className="mt-1 flex justify-between text-[11px] text-muted-foreground"><span>48 h ago</span><span>now</span></div>
          <ul className="mt-3 flex flex-wrap gap-3 text-xs">{shown.map((e) => <li key={e.app} className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: `var(--viz-${(apps.indexOf(e.app) % 6) + 1})` }} />{e.app}</li>)}<li className="flex items-center gap-1.5"><span className="h-0 w-3.5 border-t-2 border-dashed border-[#8b3fd1]" />Release</li></ul>
        </div>
      </Section>
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title={<span className="flex items-center gap-2"><Rocket className="size-4" /> Release log</span>}>
          <ul className="divide-y text-sm">{data.deploys.filter((d) => app === "all" || d.app === app).map((d) => (
            <li key={d.id} className="flex items-start gap-3 px-5 py-3"><span className="w-16 text-xs font-medium">{d.app}</span><span className="min-w-0 flex-1"><span className="block">{d.note}</span><span className="font-mono text-[11px] text-muted-foreground">{d.version}</span></span><span className="text-right text-xs text-muted-foreground">{nameOf(d.actor)}<span className="block">{rel(d.at)}</span></span></li>
          ))}</ul>
        </Section>
        <Section title="Slowest pages and endpoints" description="95th percentile this week vs. last week">
          <ul className="divide-y text-sm">{data.slow.filter((s) => app === "all" || s.app === app).map((s, i) => { const ch = ((s.p95 - s.prev) / s.prev) * 100; return (
            <li key={i} className="flex items-center gap-3 px-5 py-3"><span className="w-16 text-xs font-medium">{s.app}</span><span className="min-w-0 flex-1 truncate font-mono text-xs">{s.route}</span><span className="tabular-nums">{s.p95.toLocaleString()} ms</span><ToneBadge tone={ch > 50 ? "bad" : ch > 10 ? "warn" : ch < -10 ? "good" : "muted"} dot={false}>{ch > 0 ? "+" : ""}{Math.round(ch)}%</ToneBadge></li>
          ) })}</ul>
        </Section>
      </div>
    </>
  )
}
