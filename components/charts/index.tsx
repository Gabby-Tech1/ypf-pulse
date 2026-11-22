"use client"

/**
 * Charts for every report, built on Recharts with the validated reference
 * palette (light and dark tokens in globals.css: --viz-1…6, grid, axis, ink).
 * Specs: 2px lines with end-dots, bars ≤ 24px with 4px rounded data ends,
 * hairline grid, one y-axis, a legend whenever there are two or more series,
 * selective direct labels, and a hover tooltip on every chart. Text uses ink
 * tokens, never the series colour. Every chart has a table view beside it
 * (the Table/Charts switch), which is also the relief for the three
 * lower-contrast light colours.
 */
import { createContext, useContext, useEffect, useState, type ReactNode } from "react"
import { BarChart3, Table2 } from "lucide-react"
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipProps,
} from "recharts"
import { formatMoney } from "@/lib/money"
import { cn } from "@/lib/utils"

/** Categorical slots in fixed order. Colour follows the entity, never its rank. */
export const SERIES = ["var(--viz-1)", "var(--viz-2)", "var(--viz-3)", "var(--viz-4)", "var(--viz-5)", "var(--viz-6)"]
export const STATUS = { good: "var(--viz-good)", warn: "var(--viz-warn)", serious: "var(--viz-serious)", bad: "var(--viz-bad)" }

const num = (v: unknown) => (typeof v === "number" ? v : Number(v ?? 0))
/** Axis ticks: full under 10,000, compact above (10K, 1.2M). */
export function compact(v: number): string {
  const a = Math.abs(v)
  if (a >= 1_000_000) return `${(v / 1_000_000).toFixed(a >= 10_000_000 ? 0 : 1).replace(/\.0$/, "")}M`
  if (a >= 10_000) return `${Math.round(v / 1000)}K`
  return v.toLocaleString("en-GB", { maximumFractionDigits: 0 })
}
const money = (v: unknown) => formatMoney(num(v).toFixed(2))
const count = (v: unknown) => num(v).toLocaleString("en-GB", { maximumFractionDigits: 1 })
const FormatCtx = createContext<(v: unknown) => string>(money)
/** Charts inside show plain numbers (people, days, hours) instead of money. */
export function ChartUnits({ unit, children }: { unit: "money" | "count"; children: ReactNode }) {
  return <FormatCtx.Provider value={unit === "count" ? count : money}>{children}</FormatCtx.Provider>
}

const axis = { stroke: "var(--viz-axis)", tick: { fill: "var(--viz-muted)", fontSize: 11 }, tickLine: false }
const grid = <CartesianGrid stroke="var(--viz-grid)" strokeWidth={1} vertical={false} />

// ─── Table / Charts switch ───────────────────────────────────────────────────

export type ReportView = "table" | "charts"
/** Remembers each person's choice per report (in this browser). */
export function useReportView(key: string, initial: ReportView = "charts"): [ReportView, (v: ReportView) => void] {
  const [v, setV] = useState<ReportView>(initial)
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(`ypf.report-view.${key}`)
      if (saved === "table" || saved === "charts") setV(saved)
    } catch {
      /* ignore */
    }
  }, [key])
  const set = (n: ReportView) => {
    setV(n)
    try {
      window.localStorage.setItem(`ypf.report-view.${key}`, n)
    } catch {
      /* ignore */
    }
  }
  return [v, set]
}
export function ViewSwitch({ value, onChange }: { value: ReportView; onChange: (v: ReportView) => void }) {
  return (
    <div role="radiogroup" aria-label="Show as" className="no-print inline-flex h-9 items-center rounded-lg border bg-card p-0.5">
      {([["charts", "Charts", BarChart3], ["table", "Table", Table2]] as const).map(([k, label, Icon]) => (
        <button
          key={k}
          role="radio"
          aria-checked={value === k}
          onClick={() => onChange(k)}
          className={cn("flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors", value === k ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}
        >
          <Icon className="size-3.5" /> {label}
        </button>
      ))}
    </div>
  )
}

// ─── Frame, legend, tooltip ──────────────────────────────────────────────────

export function ChartCard({ title, subtitle, legend, children, className, footer }: { title: string; subtitle?: ReactNode; legend?: { label: string; color: string; dashed?: boolean }[]; children: ReactNode; className?: string; footer?: ReactNode }) {
  return (
    <section className={cn("surface flex flex-col gap-3 p-5 print:break-inside-avoid print:shadow-none", className)}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div>
          <h3 className="text-sm font-semibold">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>}
        </div>
        {legend && legend.length > 1 && (
          <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-[color:var(--viz-ink)]">
            {legend.map((l) => (
              <li key={l.label} className="flex items-center gap-1.5">
                {l.dashed ? <span className="h-0 w-3.5 border-t-2 border-dashed" style={{ borderColor: l.color }} /> : <span className="size-2.5 rounded-sm" style={{ background: l.color }} />}
                {l.label}
              </li>
            ))}
          </ul>
        )}
      </div>
      {children}
      {footer && <div className="text-xs text-muted-foreground">{footer}</div>}
    </section>
  )
}

function TipBox({ active, payload, label, names }: TooltipProps<number, string> & { names?: Record<string, string> }) {
  const fmt = useContext(FormatCtx)
  if (!active || !payload?.length) return null
  return (
    <div className="min-w-40 rounded-lg border bg-popover px-3 py-2 text-xs shadow-lg">
      {label !== undefined && <p className="mb-1.5 font-medium text-foreground">{String(label)}</p>}
      <ul className="space-y-1">
        {payload.map((p) => (
          <li key={String(p.dataKey)} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-muted-foreground"><span className="size-2 rounded-sm" style={{ background: (p.color as string) ?? p.payload?.fill }} />{names?.[String(p.dataKey)] ?? p.name}</span>
            <span className="font-medium tabular-nums text-foreground">{fmt(p.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Value at the bar tip, one line, never on a zero bar. */
function TipLabel(p: { x?: number | string; y?: number | string; width?: number | string; height?: number | string; value?: unknown }) {
  const fmt = useContext(FormatCtx)
  const v = num(p.value)
  if (!v) return null
  const x = num(p.x) + num(p.width) + 6
  const y = num(p.y) + num(p.height) / 2
  return <text x={x} y={y} dominantBaseline="central" fill="var(--viz-ink)" fontSize={11} className="tabular-nums">{fmt(v)}</text>
}

// ─── Line chart (change over time) ───────────────────────────────────────────

export interface LineSeries { key: string; label: string; color: string; dashed?: boolean; area?: boolean }
export function TrendChart({ data, x, series, height = 260, zeroLine }: { data: Record<string, unknown>[]; x: string; series: LineSeries[]; height?: number; zeroLine?: boolean }) {
  const names = Object.fromEntries(series.map((s) => [s.key, s.label]))
  const Chart = series.some((s) => s.area) ? AreaChart : LineChart
  const last = data.length - 1
  return (
    <div style={{ height }} role="img" aria-label={`Line chart: ${series.map((s) => s.label).join(", ")} by ${x}`}>
      <ResponsiveContainer width="100%" height="100%">
        <Chart data={data} margin={{ top: 12, right: 16, bottom: 0, left: 0 }}>
          {grid}
          <XAxis dataKey={x} {...axis} />
          <YAxis {...axis} axisLine={false} width={52} tickFormatter={(v) => compact(num(v))} />
          {zeroLine && <ReferenceLine y={0} stroke="var(--viz-axis)" />}
          <Tooltip content={<TipBox names={names} />} cursor={{ stroke: "var(--viz-axis)", strokeWidth: 1 }} />
          {series.map((s) =>
            s.area ? (
              <Area key={s.key} type="linear" dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2} fill={s.color} fillOpacity={0.1} dot={false} activeDot={{ r: 5, stroke: "var(--card)", strokeWidth: 2 }} isAnimationActive={false} />
            ) : (
              <Line
                key={s.key}
                type="linear"
                dataKey={s.key}
                name={s.label}
                stroke={s.color}
                strokeWidth={2}
                strokeDasharray={s.dashed ? "5 4" : undefined}
                strokeLinecap="round"
                strokeLinejoin="round"
                isAnimationActive={false}
                dot={(p: { cx?: number; cy?: number; index?: number }) => (p.index === last && p.cx !== undefined && p.cy !== undefined ? <circle key={`${s.key}-end`} cx={p.cx} cy={p.cy} r={4.5} fill={s.color} stroke="var(--card)" strokeWidth={2} /> : <g key={`${s.key}-${p.index}`} />)}
                activeDot={{ r: 5, stroke: "var(--card)", strokeWidth: 2 }}
              />
            ),
          )}
        </Chart>
      </ResponsiveContainer>
    </div>
  )
}

// ─── Bars (compare parts, rank, budget vs actual) ────────────────────────────

export interface BarSeries { key: string; label: string; color: string }
/**
 * Horizontal bars, one row per item, largest first unless the order matters.
 * With one series: a single hue and the value at each bar tip.
 * With several: grouped bars and a legend.
 */
export function HBars({ data, labelKey, series, max, valueLabels = true, rowHeight, labelWidth = 150 }: { data: Record<string, unknown>[]; labelKey: string; series: BarSeries[]; max?: number; valueLabels?: boolean; rowHeight?: number; labelWidth?: number }) {
  const names = Object.fromEntries(series.map((s) => [s.key, s.label]))
  const per = rowHeight ?? (series.length > 1 ? 18 + series.length * 14 : 34)
  const height = Math.max(120, data.length * per + 24)
  const bar = series.length > 1 ? 12 : 18
  return (
    <div style={{ height }} role="img" aria-label={`Bar chart: ${series.map((s) => s.label).join(", ")}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: valueLabels ? 118 : 16, bottom: 0, left: 0 }} barGap={2} barCategoryGap="22%">
          <CartesianGrid stroke="var(--viz-grid)" strokeWidth={1} horizontal={false} />
          <XAxis type="number" {...axis} axisLine={false} tickFormatter={(v) => compact(num(v))} domain={[0, max ?? "auto"]} />
          <YAxis type="category" dataKey={labelKey} {...axis} width={labelWidth} tick={{ fill: "var(--viz-ink)", fontSize: 12 }} interval={0} />
          <Tooltip content={<TipBox names={names} />} cursor={{ fill: "var(--viz-grid)", opacity: 0.5 }} />
          {series.map((s) => (
            <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} barSize={bar} radius={[0, 4, 4, 0]} isAnimationActive={false}>
              {valueLabels && <LabelList dataKey={s.key} content={TipLabel} />}
            </Bar>
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

/** Vertical columns over time or categories, grouped when there are several series. */
export function Columns({ data, x, series, height = 260, stacked }: { data: Record<string, unknown>[]; x: string; series: BarSeries[]; height?: number; stacked?: boolean }) {
  const names = Object.fromEntries(series.map((s) => [s.key, s.label]))
  return (
    <div style={{ height }} role="img" aria-label={`Column chart: ${series.map((s) => s.label).join(", ")}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 12, right: 8, bottom: 0, left: 0 }} barGap={2} barCategoryGap="28%">
          {grid}
          <XAxis dataKey={x} {...axis} interval={0} tick={{ fill: "var(--viz-muted)", fontSize: 11 }} />
          <YAxis {...axis} axisLine={false} width={52} tickFormatter={(v) => compact(num(v))} />
          <Tooltip content={<TipBox names={names} />} cursor={{ fill: "var(--viz-grid)", opacity: 0.5 }} />
          {series.map((s, i) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              name={s.label}
              fill={s.color}
              stackId={stacked ? "s" : undefined}
              maxBarSize={24}
              stroke={stacked ? "var(--card)" : undefined}
              strokeWidth={stacked ? 2 : 0}
              radius={stacked ? (i === series.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]) : [4, 4, 0, 0]}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

/** Stacked horizontal bars (e.g. what each supplier is owed, by how late). */
export function StackedHBars({ data, labelKey, series }: { data: Record<string, unknown>[]; labelKey: string; series: BarSeries[] }) {
  const names = Object.fromEntries(series.map((s) => [s.key, s.label]))
  const height = Math.max(120, data.length * 36 + 24)
  return (
    <div style={{ height }} role="img" aria-label="Stacked bar chart">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, bottom: 0, left: 0 }} barCategoryGap="24%">
          <CartesianGrid stroke="var(--viz-grid)" strokeWidth={1} horizontal={false} />
          <XAxis type="number" {...axis} axisLine={false} tickFormatter={(v) => compact(num(v))} />
          <YAxis type="category" dataKey={labelKey} {...axis} width={150} tick={{ fill: "var(--viz-ink)", fontSize: 12 }} interval={0} />
          <Tooltip content={<TipBox names={names} />} cursor={{ fill: "var(--viz-grid)", opacity: 0.5 }} />
          {series.map((s, i) => (
            <Bar key={s.key} dataKey={s.key} name={s.label} stackId="a" fill={s.color} barSize={18} stroke="var(--card)" strokeWidth={2} radius={i === series.length - 1 ? [0, 4, 4, 0] : [0, 0, 0, 0]} isAnimationActive={false} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

// ─── Part of a whole ─────────────────────────────────────────────────────────

export interface Part { label: string; value: number; color?: string }
/** More than six parts fold the smallest into "Other" so no colour is ever generated. */
export function foldParts(parts: Part[], max = 6): Part[] {
  const sorted = parts.filter((p) => p.value > 0).sort((a, b) => b.value - a.value)
  if (sorted.length <= max) return sorted
  const keep = sorted.slice(0, max - 1)
  const rest = sorted.slice(max - 1).reduce((s, p) => s + p.value, 0)
  return [...keep, { label: "Other", value: rest }]
}

/**
 * Donut with its key beside it: name, amount and share for every slice, so
 * nothing relies on matching colours. Slices separated by a 2px surface gap.
 */
export function Donut({ parts, centerLabel, height = 180 }: { parts: Part[]; centerLabel?: string; height?: number }) {
  const fmt = useContext(FormatCtx)
  const data = foldParts(parts).map((p, i) => ({ ...p, color: p.color ?? SERIES[i % SERIES.length] }))
  const total = data.reduce((s, p) => s + p.value, 0)
  if (!total) return <p className="py-8 text-center text-sm text-muted-foreground">Nothing in this period.</p>
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
      <div className="relative shrink-0" style={{ height, width: height }} role="img" aria-label={`Donut chart: ${data.map((d) => `${d.label} ${Math.round((d.value / total) * 100)}%`).join(", ")}`}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Tooltip content={({ active, payload }) => (active && payload?.length ? <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-lg"><p className="font-medium">{payload[0].name}</p><p className="tabular-nums">{fmt(payload[0].value)} · {Math.round((num(payload[0].value) / total) * 100)}%</p></div> : null)} />
            <Pie data={data} dataKey="value" nameKey="label" innerRadius="62%" outerRadius="92%" paddingAngle={0} stroke="var(--card)" strokeWidth={2} startAngle={90} endAngle={-270} isAnimationActive={false}>
              {data.map((d) => <Cell key={d.label} fill={d.color} />)}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[11px] text-muted-foreground">{centerLabel ?? "Total"}</span>
          <span className="text-sm font-semibold tabular-nums">{compact(total)}</span>
        </div>
      </div>
      <ul className="min-w-[220px] flex-1 space-y-2 text-sm">
        {data.map((d) => (
          <li key={d.label} className="flex items-start justify-between gap-3">
            <span className="flex min-w-0 items-start gap-2"><span className="mt-1 size-2.5 shrink-0 rounded-sm" style={{ background: d.color }} /><span className="break-words">{d.label}</span></span>
            <span className="shrink-0 tabular-nums text-muted-foreground"><span className="font-medium text-foreground">{fmt(d.value)}</span> · {Math.round((d.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** One ratio per named row against its own whole (budget used per programme), with status by icon-free label + colour. */
export function MeterList({ rows }: { rows: { label: string; used: number; total: number; note?: string }[] }) {
  return (
    <ul className="space-y-3">
      {rows.map((r) => {
        const pct = r.total ? Math.round((r.used / r.total) * 100) : 0
        const tone = pct > 100 ? { c: STATUS.bad, t: "Over budget" } : pct >= 75 ? { c: STATUS.warn, t: "Watch" } : { c: "var(--viz-1)", t: "On track" }
        return (
          <li key={r.label} className="space-y-1">
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="font-medium">{r.label}</span>
              <span className="text-xs text-muted-foreground"><span className="font-medium text-foreground tabular-nums">{pct}%</span> · {tone.t}</span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full" style={{ background: "var(--viz-grid)" }}>
              <div className="h-full rounded-full" style={{ width: `${Math.min(100, pct)}%`, background: tone.c }} />
            </div>
            <p className="text-xs text-muted-foreground tabular-nums">{money(r.used)} of {money(r.total)}{r.note ? ` · ${r.note}` : ""}</p>
          </li>
        )
      })}
    </ul>
  )
}
