"use client"

import type { ReactNode } from "react"
import Link from "next/link"
import { AlertTriangle, ArrowUpRight, Inbox, type LucideIcon } from "lucide-react"
import { Skeleton } from "@/components/ui/skeleton"
import { errorMessage } from "@/lib/api-error"
import { formatMoney } from "@/lib/money"
import { cn } from "@/lib/utils"

export function PageHeader({ title, description, actions, eyebrow }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0 space-y-1.5">
        {eyebrow && <div className="text-xs font-medium text-muted-foreground">{eyebrow}</div>}
        <h1 className="text-[26px] leading-tight font-semibold tracking-tight text-balance">{title}</h1>
        {description && <p className="max-w-3xl text-sm text-muted-foreground text-pretty">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

/** Tabular, right-aligned money. */
export function Amount({ value, currency, className, muted }: { value: string | null | undefined; currency?: string; className?: string; muted?: boolean }) {
  return <span className={cn("tabular whitespace-nowrap", muted && "text-muted-foreground", className)}>{formatMoney(value, currency)}</span>
}

type Tone = "good" | "warn" | "bad" | "info" | "brand" | "muted"
const TONES: Record<Tone, { pill: string; dot: string }> = {
  good: { pill: "bg-emerald-50 text-emerald-700 ring-emerald-600/15 dark:bg-emerald-500/10 dark:text-emerald-300", dot: "bg-emerald-500" },
  warn: { pill: "bg-amber-50 text-amber-800 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300", dot: "bg-amber-500" },
  bad: { pill: "bg-red-50 text-red-700 ring-red-600/15 dark:bg-red-500/10 dark:text-red-300", dot: "bg-red-500" },
  info: { pill: "bg-sky-50 text-sky-700 ring-sky-600/15 dark:bg-sky-500/10 dark:text-sky-300", dot: "bg-sky-500" },
  brand: { pill: "bg-accent text-accent-foreground ring-primary/15", dot: "bg-primary" },
  muted: { pill: "bg-muted text-muted-foreground ring-border", dot: "bg-muted-foreground/50" },
}
const STATUS_TONE: Record<string, Tone> = {
  DRAFT: "muted", PENDING_APPROVAL: "warn", APPROVED: "info", PARTIALLY_PAID: "brand", IN_BATCH: "brand", PAID: "good", SUCCESS: "good",
  RELEASED: "good", ACTIVE: "good", OPEN: "warn", QUEUED: "muted", SENT: "info", HELD: "warn", PENDING_VERIFICATION: "warn",
  REJECTED: "bad", FAILED: "bad", REVERSED: "bad", BLOCKED: "bad", CANCELLED: "muted", RETIRED: "muted", CLOSED: "muted",
  DISBURSED: "brand", POSTED: "good", ACCEPTED: "good", PENDING: "warn",
  PRE_HIRE: "info", NOTICE: "warn", TERMINATED: "muted", ON_LEAVE: "info", SUBMITTED: "warn", RETURNED: "bad", FILLED: "good", VACANT: "warn", FROZEN: "muted",
  SIGNED: "good", DECLINED: "bad", WITHDRAWN: "muted", CALCULATED: "warn", HR_APPROVED: "info", IN_PROGRESS: "warn", DONE: "good", SCHEDULED: "info",
  APPLIED: "muted", SCREEN: "info", INTERVIEW: "brand", REFERENCE: "brand", OFFER: "warn", HIRED: "good",
}
const STATUS_LABEL: Record<string, string> = {
  PENDING_APPROVAL: "Awaiting approval", PARTIALLY_PAID: "Part paid", IN_BATCH: "In a payment run", PENDING_VERIFICATION: "Not verified",
  SUCCESS: "Paid", DISBURSED: "Paid out", RETIRED: "Settled", RELEASED: "Released",
  PENDING: "Waiting", PRE_HIRE: "Starting soon", NOTICE: "Leaving", SUBMITTED: "Submitted", RETURNED: "Sent back", SENT: "Sent", OPEN: "Open",
  CALCULATED: "Calculated", HR_APPROVED: "HR approved", IN_PROGRESS: "In progress", SCREEN: "Screening", APPLIED: "New",
}
export const statusLabel = (s: string) => STATUS_LABEL[s] ?? s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ")

export function ToneBadge({ tone, children, dot = true, className }: { tone: Tone; children: ReactNode; dot?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset", TONES[tone].pill, className)}>
      {dot && <span className={cn("size-1.5 rounded-full", TONES[tone].dot)} />}
      {children}
    </span>
  )
}
export function StatusBadge({ status }: { status: string }) {
  return <ToneBadge tone={STATUS_TONE[status] ?? "muted"}>{statusLabel(status)}</ToneBadge>
}

export function EmptyState({ title, description, action, icon: Icon = Inbox }: { title: string; description?: string; action?: ReactNode; icon?: LucideIcon }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed bg-card/50 px-6 py-14 text-center">
      <span className="mb-1 flex size-11 items-center justify-center rounded-full bg-accent text-accent-foreground"><Icon className="size-5" /></span>
      <p className="font-medium">{title}</p>
      {description && <p className="max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

export function ErrorState({ error }: { error: unknown }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-xl border border-destructive/25 bg-destructive/5 p-4 text-sm">
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" />
      <p>{errorMessage(error)}</p>
    </div>
  )
}

export function LoadingRows({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-12 w-full rounded-lg" />)}
    </div>
  )
}

/** Label/value pairs for detail pages. */
export function Facts({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((i) => (
        <div key={i.label} className="space-y-1">
          <dt className="text-xs font-medium text-muted-foreground">{i.label}</dt>
          <dd className="text-sm font-medium">{i.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** A KPI tile. */
export function StatCard({ label, value, hint, icon: Icon, href, tone, children }: { label: string; value: ReactNode; hint?: ReactNode; icon?: LucideIcon; href?: string; tone?: "attention" | "bad"; children?: ReactNode }) {
  const body = (
    <div className={cn("surface group flex h-full flex-col gap-3 p-5 transition-all", href && "hover:-translate-y-px hover:border-ring/30 hover:shadow-md")}>
      <div className="flex items-center justify-between">
        <span className="text-sm text-muted-foreground">{label}</span>
        {href ? <ArrowUpRight className="size-4 text-muted-foreground/60 transition-colors group-hover:text-foreground" /> : Icon && <Icon className="size-4 text-muted-foreground" />}
      </div>
      <div className={cn("text-2xl font-semibold tracking-tight tabular", tone === "bad" && "text-destructive", tone === "attention" && "text-[color:var(--attention)]")}>{value}</div>
      {hint && <div className="text-xs text-muted-foreground">{hint}</div>}
      {children}
    </div>
  )
  return href ? <Link href={href} className="block rounded-xl focus-visible:ring-2 focus-visible:ring-ring">{body}</Link> : body
}

/** A titled card section. */
export function Panel({ title, description, actions, children, className, bodyClassName }: { title?: ReactNode; description?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; bodyClassName?: string }) {
  return (
    <section className={cn("surface", className)}>
      {(title || actions) && (
        <header className="flex items-start justify-between gap-3 px-5 pt-5">
          <div className="space-y-0.5">
            {title && <h2 className="text-[15px] font-semibold">{title}</h2>}
            {description && <p className="text-sm text-muted-foreground">{description}</p>}
          </div>
          {actions}
        </header>
      )}
      <div className={cn("p-5", bodyClassName)}>{children}</div>
    </section>
  )
}

/** Horizontal usage meter (budget used, float level…). */
export function Meter({ percent, className, goodWhenHigh }: { percent: number; className?: string; goodWhenHigh?: boolean }) {
  const p = Math.max(0, percent)
  const tone = goodWhenHigh ? (p >= 100 ? "bg-[color:var(--success)]" : "bg-primary") : p > 100 ? "bg-destructive" : p >= 85 ? "bg-[color:var(--attention)]" : "bg-primary"
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-muted", className)} role="meter" aria-valuenow={p} aria-valuemin={0} aria-valuemax={100}>
      <div className={cn("h-full rounded-full transition-all", tone)} style={{ width: `${Math.min(100, p)}%` }} />
    </div>
  )
}
