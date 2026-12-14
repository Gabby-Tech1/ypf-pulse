"use client"

/** Small shared pieces for Pulse screens. */
import { useState, type ReactNode } from "react"
import { ToneBadge } from "@/components/common"
import type { FindingStatus, ServiceState, Severity, Tone } from "@/lib/pulse/types"
import { cn } from "@/lib/utils"

export const STATE: Record<ServiceState, { label: string; tone: Tone; dot: string }> = {
  up: { label: "Up", tone: "good", dot: "bg-emerald-500" },
  degraded: { label: "Slow", tone: "warn", dot: "bg-amber-500" },
  down: { label: "Down", tone: "bad", dot: "bg-red-500" },
  maintenance: { label: "Maintenance", tone: "info", dot: "bg-sky-500" },
  unknown: { label: "Not checked yet", tone: "muted", dot: "bg-slate-400" },
}
export const SEV: Record<Severity, { label: string; tone: Tone }> = {
  critical: { label: "Critical", tone: "bad" },
  high: { label: "High", tone: "warn" },
  medium: { label: "Medium", tone: "info" },
  low: { label: "Low", tone: "muted" },
}
export const FSTATUS: Record<FindingStatus, { label: string; tone: Tone }> = {
  open: { label: "Open", tone: "warn" },
  in_progress: { label: "Being fixed", tone: "brand" },
  fixed_pending_verify: { label: "Fixed, checking", tone: "info" },
  closed: { label: "Closed", tone: "good" },
  risk_accepted: { label: "Risk accepted", tone: "muted" },
  false_positive: { label: "Not a problem", tone: "muted" },
}

export function StateDot({ state, pulse = true, className }: { state: ServiceState; pulse?: boolean; className?: string }) {
  return (
    <span className={cn("relative inline-flex size-2.5 shrink-0", className)} aria-label={STATE[state].label} role="img">
      {pulse && state !== "up" && <span className={cn("absolute inset-0 animate-ping rounded-full opacity-60", STATE[state].dot)} />}
      <span className={cn("relative size-2.5 rounded-full", STATE[state].dot)} />
    </span>
  )
}
export const SevBadge = ({ s }: { s: Severity }) => <ToneBadge tone={SEV[s].tone}>{SEV[s].label}</ToneBadge>

/** Relative time in plain words: "6 min ago", "in 3 days". */
export function rel(iso: string | null | undefined) {
  if (!iso) return "never"
  const ms = Date.parse(iso) - Date.now()
  const a = Math.abs(ms)
  const f = (n: number, u: string) => `${n} ${u}${n === 1 ? "" : "s"}`
  const t = a < 60_000 ? "just now" : a < 3_600_000 ? f(Math.round(a / 60_000), "min") : a < 86_400_000 ? f(Math.round(a / 3_600_000), "hour") : f(Math.round(a / 86_400_000), "day")
  if (t === "just now") return t
  return ms < 0 ? `${t} ago` : `in ${t}`
}
export const daysUntil = (iso: string) => Math.ceil((Date.parse(iso) - Date.now()) / 86_400_000)
export const when = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—")

/** Where the pointer is over a chart, as a fraction of its width, mapped to the nearest point. */
function useHoverIndex(count: number) {
  const [i, setI] = useState<number | null>(null)
  const onMove = (e: React.PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const f = Math.min(1, Math.max(0, (e.clientX - r.left) / Math.max(1, r.width)))
    setI(Math.round(f * (count - 1)))
  }
  const onKey = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === "ArrowLeft") { e.preventDefault(); setI((v) => Math.max(0, (v ?? count) - 1)) }
    if (e.key === "ArrowRight") { e.preventDefault(); setI((v) => Math.min(count - 1, (v ?? -1) + 1)) }
    if (e.key === "Escape") setI(null)
  }
  return { i, setI, bind: { onPointerMove: onMove, onPointerLeave: () => setI(null), onKeyDown: onKey, onBlur: () => setI(null), tabIndex: 0 } }
}

/** The floating box shown while hovering a chart. Kept inside the chart's edges. */
export function ChartTip({ x, children, top = -6, inside = false }: { x: number; children: ReactNode; top?: number; inside?: boolean }) {
  // Inside: sits within the chart, on the side away from the pointer, so tall tooltips never get cut off.
  const style = inside ? (x > 0.5 ? { right: `${(1 - x) * 100 + 2}%`, top } : { left: `${x * 100 + 2}%`, top }) : { left: `${Math.min(92, Math.max(8, x * 100))}%`, top }
  return (
    <div role="status" className={cn("pointer-events-none absolute z-20 rounded-lg border bg-popover px-2.5 py-1.5 text-xs whitespace-nowrap text-popover-foreground shadow-lg", !inside && "-translate-x-1/2 -translate-y-full")} style={style}>
      {children}
    </div>
  )
}

/**
 * A small line chart; gaps (red) are failed checks. Hover (or focus and use
 * the arrow keys) to see each point's time and value.
 */
export function Spark({ values, className, height = 28, tone = "var(--viz-1)", label, format, name }: { values: (number | null)[]; className?: string; height?: number; tone?: string; label?: (i: number) => string; format?: (v: number | null) => string; name?: string }) {
  const { i, bind } = useHoverIndex(values.length)
  const nums = values.filter((v): v is number => v !== null)
  const max = Math.max(1, ...nums)
  const w = 120
  const step = w / Math.max(1, values.length - 1)
  const yOf = (v: number) => height - 2 - (v / max) * (height - 4)
  const parts: string[] = []
  let pen = false
  values.forEach((v, k) => {
    if (v === null) { pen = false; return }
    parts.push(`${pen ? "L" : "M"}${(k * step).toFixed(1)},${yOf(v).toFixed(1)}`)
    pen = true
  })
  const fails = values.map((v, k) => (v === null ? k : -1)).filter((k) => k >= 0)
  const fx = (k: number) => (values.length > 1 ? k / (values.length - 1) : 0.5)
  const fmt = format ?? ((v: number | null) => (v === null ? "No data" : v.toLocaleString("en-GB")))
  const hv = i === null ? undefined : values[i]
  return (
    <div className={cn("relative cursor-crosshair outline-none focus-visible:ring-2 focus-visible:ring-ring/50 rounded", className)} style={{ height }} {...bind} role="img" aria-label={`${name ?? "Chart"}: ${values.length} points, highest ${fmt(max)}. Focus and use the arrow keys to read each point.`}>
      <svg viewBox={`0 0 ${w} ${height}`} className="block size-full" preserveAspectRatio="none" aria-hidden>
        {fails.map((k) => <rect key={k} x={k * step - step / 2} y={0} width={step} height={height} fill="rgb(239 68 68 / 0.25)" />)}
        <path d={parts.join(" ")} fill="none" stroke={tone} strokeWidth={1.6} vectorEffect="non-scaling-stroke" />
      </svg>
      {i !== null && <>
        <span className="pointer-events-none absolute inset-y-0 w-px bg-foreground/40" style={{ left: `${fx(i) * 100}%` }} />
        {hv !== null && hv !== undefined && <span className="pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background shadow" style={{ left: `${fx(i) * 100}%`, top: `${(yOf(hv) / height) * 100}%`, background: tone }} />}
        <ChartTip x={fx(i)}>
          {label && <span className="block text-[10px] text-muted-foreground">{label(i)}</span>}
          <span className={cn("font-medium tabular-nums", (hv === null || hv === undefined) && "text-red-600")}>{fmt(hv ?? null)}</span>
        </ChartTip>
      </>}
    </div>
  )
}

/** 30 small bars, one per day, coloured by uptime. Hover a bar to see that day. */
export function UptimeBars({ days, target, label }: { days: (number | null)[]; target: number; label?: (i: number) => string }) {
  const { i, setI, bind } = useHoverIndex(days.length)
  const dayLabel = label ?? ((k: number) => { const d = new Date(Date.now() - (days.length - 1 - k) * 86_400_000); return k === days.length - 1 ? "Today" : d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) })
  const fx = (k: number) => (k + 0.5) / days.length
  return (
    <div className="relative outline-none focus-visible:ring-2 focus-visible:ring-ring/50 rounded" {...bind} role="img" aria-label={`Uptime over ${days.length} days, lowest ${Math.min(...days.filter((d): d is number => d !== null), 100).toFixed(2)}%. Focus and use the arrow keys to read each day.`}>
      <div className="flex h-7 items-end gap-[2px]">
        {days.map((d, k) => <span key={k} onPointerEnter={() => setI(k)} className={cn("h-full flex-1 rounded-[2px] transition-opacity", d === null ? "bg-muted" : d >= target ? "bg-emerald-500/80" : d >= target - 0.5 ? "bg-amber-500/80" : "bg-red-500/80", i !== null && i !== k && "opacity-45")} />)}
      </div>
      {i !== null && (
        <ChartTip x={fx(i)}>
          <span className="block text-[10px] text-muted-foreground">{dayLabel(i)}</span>
          {days[i] === null ? <span className="text-muted-foreground">No checks that day</span> : <><span className="font-medium tabular-nums">{days[i]!.toFixed(2)}% up</span>
          <span className={cn("ml-1.5 text-[10px]", days[i]! >= target ? "text-emerald-600" : "text-amber-600")}>{days[i]! >= target ? "met target" : `below ${target}%`}</span></>}
        </ChartTip>
      )}
    </div>
  )
}

export function Section({ title, description, actions, children, className, id }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={cn("surface overflow-hidden", className)}>
      <header className="flex flex-wrap items-start justify-between gap-3 border-b px-5 py-3.5">
        <div><h2 className="text-sm font-semibold">{title}</h2>{description && <p className="text-xs text-muted-foreground">{description}</p>}</div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </header>
      {children}
    </section>
  )
}

/** Labels for the last-hour latency charts (one point a minute) and daily-use charts (one point a day). */
export const minuteLabel = (count: number) => (i: number) => { const back = count - 1 - i; const t = new Date(Date.now() - back * 60_000); return `${back === 0 ? "Now" : `${back} min ago`} · ${t.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}` }
export const dayLabel = (count: number) => (i: number) => { const back = count - 1 - i; const d = new Date(Date.now() - back * 86_400_000); return back === 0 ? "Today" : back === 1 ? `Yesterday · ${d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}` : d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) }
export const msFormat = (v: number | null) => (v === null ? "Check failed" : `${v.toLocaleString("en-GB")} ms`)

export const LEVEL_TONE: Record<"ok" | "warn" | "critical" | "unknown", Tone> = { ok: "good", warn: "warn", critical: "bad", unknown: "muted" }

/** Average of the days that were checked (null when none were). */
export const avgUptime = (days: (number | null)[]): number | null => { const v = days.filter((d): d is number => d !== null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null }
