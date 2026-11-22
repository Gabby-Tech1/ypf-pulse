"use client"

/** Small shared pieces for Pulse screens. */
import type { ReactNode } from "react"
import { ToneBadge } from "@/components/common"
import type { FindingStatus, ServiceState, Severity, Tone } from "@/lib/pulse/types"
import { cn } from "@/lib/utils"

export const STATE: Record<ServiceState, { label: string; tone: Tone; dot: string }> = {
  up: { label: "Up", tone: "good", dot: "bg-emerald-500" },
  degraded: { label: "Slow", tone: "warn", dot: "bg-amber-500" },
  down: { label: "Down", tone: "bad", dot: "bg-red-500" },
  maintenance: { label: "Maintenance", tone: "info", dot: "bg-sky-500" },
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

/** A tiny line chart; gaps for failed checks. */
export function Spark({ values, className, height = 28, tone = "var(--viz-1)" }: { values: (number | null)[]; className?: string; height?: number; tone?: string }) {
  const nums = values.filter((v): v is number => v !== null)
  const max = Math.max(1, ...nums)
  const w = 120
  const step = w / Math.max(1, values.length - 1)
  const parts: string[] = []
  let pen = false
  values.forEach((v, i) => {
    if (v === null) { pen = false; return }
    const x = i * step
    const y = height - 2 - (v / max) * (height - 4)
    parts.push(`${pen ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`)
    pen = true
  })
  const fails = values.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0)
  return (
    <svg viewBox={`0 0 ${w} ${height}`} className={cn("w-full", className)} preserveAspectRatio="none" aria-hidden>
      {fails.map((i) => <rect key={i} x={i * step - step / 2} y={0} width={step} height={height} fill="rgb(239 68 68 / 0.25)" />)}
      <path d={parts.join(" ")} fill="none" stroke={tone} strokeWidth={1.6} vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

/** 30 small bars, one per day, coloured by uptime. */
export function UptimeBars({ days, target }: { days: number[]; target: number }) {
  return (
    <div className="flex h-7 items-end gap-[2px]" role="img" aria-label={`Uptime over 30 days, lowest ${Math.min(...days).toFixed(2)}%`}>
      {days.map((d, i) => <span key={i} title={`${d.toFixed(2)}%`} className={cn("h-full flex-1 rounded-[2px]", d >= target ? "bg-emerald-500/80" : d >= target - 0.5 ? "bg-amber-500/80" : "bg-red-500/80")} />)}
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

export const LEVEL_TONE: Record<"ok" | "warn" | "critical", Tone> = { ok: "good", warn: "warn", critical: "bad" }
