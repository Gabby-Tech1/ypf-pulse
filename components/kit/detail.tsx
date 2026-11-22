"use client"

/**
 * Layout for any single document (a request, bill, payment run, journal…):
 *   DetailHeader  type · reference · status, title, key amount, actions
 *   DetailGrid    main column + side column (summary, approval history)
 * plus line items, summaries and notices. Every module's detail pages use
 * these, so documents look and behave the same everywhere.
 */
import type { ReactNode } from "react"
import Link from "next/link"
import { AlertTriangle, ArrowLeft, CheckCircle2, Info, type LucideIcon, ShieldAlert } from "lucide-react"
import { Amount, ErrorState, LoadingRows } from "@/components/common"
import { cn } from "@/lib/utils"

export function DetailHeader({
  back,
  icon: Icon,
  kind,
  reference,
  status,
  title,
  subtitle,
  amount,
  amountLabel,
  actions,
}: {
  back?: { href: string; label: string }
  icon: LucideIcon
  kind: string
  reference?: string | null
  status?: ReactNode
  title: ReactNode
  subtitle?: ReactNode
  amount?: string | null
  amountLabel?: string
  actions?: ReactNode
}) {
  return (
    <header className="space-y-4">
      {back && (
        <Link href={back.href} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground md:hidden">
          <ArrowLeft className="size-4" /> {back.label}
        </Link>
      )}
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground ring-1 ring-primary/10"><Icon className="size-5" /></span>
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="font-medium text-foreground/80">{kind}</span>
              {reference && <span className="rounded-md bg-muted px-1.5 py-0.5 font-mono">{reference}</span>}
              {status}
            </div>
            <h1 className="text-2xl leading-tight font-semibold tracking-tight text-balance">{title}</h1>
            {subtitle && <p className="max-w-2xl text-sm text-muted-foreground text-pretty">{subtitle}</p>}
          </div>
        </div>
        <div className="flex shrink-0 flex-col gap-3 lg:items-end">
          {amount != null && (
            <div className="lg:text-right">
              {amountLabel && <p className="text-xs text-muted-foreground">{amountLabel}</p>}
              <Amount value={amount} className="text-3xl font-semibold tracking-tight" />
            </div>
          )}
          {actions && <div className="flex flex-wrap gap-2 lg:justify-end">{actions}</div>}
        </div>
      </div>
    </header>
  )
}

export function DetailGrid({ main, side }: { main: ReactNode; side?: ReactNode }) {
  if (!side) return <div className="space-y-5">{main}</div>
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-5">{main}</div>
      <aside className="space-y-5">{side}</aside>
    </div>
  )
}

/** Card with a title, for the main or side column. */
export function Block({ title, description, actions, children, className, flush }: { title?: ReactNode; description?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) {
  return (
    <section className={cn("surface", className)}>
      {(title || actions) && (
        <div className="flex items-start justify-between gap-3 border-b px-5 py-3.5">
          <div>
            {title && <h2 className="text-sm font-semibold">{title}</h2>}
            {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
          </div>
          {actions}
        </div>
      )}
      <div className={flush ? "" : "p-5"}>{children}</div>
    </section>
  )
}

/** Vertical label/value list for the side column. */
export function SummaryList({ items }: { items: { label: string; value: ReactNode; strong?: boolean }[] }) {
  return (
    <dl className="divide-y">
      {items.map((i) => (
        <div key={i.label} className="flex items-baseline justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
          <dt className="text-sm text-muted-foreground">{i.label}</dt>
          <dd className={cn("text-right text-sm", i.strong ? "font-semibold" : "font-medium")}>{i.value}</dd>
        </div>
      ))}
    </dl>
  )
}

export interface LineItem {
  key: string | number
  title: ReactNode
  meta?: ReactNode
  extra?: ReactNode
  amount: string
  muted?: boolean
}
/** Itemised list with a total row; scrolls nowhere, wraps on phones. */
export function LineItems({ items, total, totalLabel = "Total", footer }: { items: LineItem[]; total?: string; totalLabel?: string; footer?: ReactNode }) {
  return (
    <div>
      <ul className="divide-y">
        {items.map((i) => (
          <li key={i.key} className="flex items-start justify-between gap-4 px-5 py-3.5">
            <div className="min-w-0 space-y-0.5">
              <div className="text-sm font-medium">{i.title}</div>
              {i.meta && <div className="text-xs text-muted-foreground">{i.meta}</div>}
              {i.extra}
            </div>
            <Amount value={i.amount} className={cn("shrink-0 text-sm font-medium", i.muted && "text-muted-foreground")} />
          </li>
        ))}
      </ul>
      {total != null && (
        <div className="flex items-center justify-between border-t bg-muted/30 px-5 py-3">
          <span className="text-sm font-medium">{totalLabel}</span>
          <Amount value={total} className="text-sm font-semibold" />
        </div>
      )}
      {footer && <div className="border-t px-5 py-3 text-xs text-muted-foreground">{footer}</div>}
    </div>
  )
}

const CALLOUT = {
  info: { cls: "border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-500/25 dark:bg-sky-500/10 dark:text-sky-200", icon: Info },
  warn: { cls: "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-200", icon: AlertTriangle },
  bad: { cls: "border-red-200 bg-red-50 text-red-900 dark:border-red-500/25 dark:bg-red-500/10 dark:text-red-200", icon: ShieldAlert },
  good: { cls: "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-200", icon: CheckCircle2 },
} as const
export function Callout({ tone = "info", title, children, action }: { tone?: keyof typeof CALLOUT; title?: ReactNode; children?: ReactNode; action?: ReactNode }) {
  const c = CALLOUT[tone]
  return (
    <div className={cn("flex items-start gap-3 rounded-xl border px-4 py-3 text-sm", c.cls)}>
      <c.icon className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0 flex-1 space-y-0.5">
        {title && <p className="font-medium">{title}</p>}
        {children && <div className="opacity-90">{children}</div>}
      </div>
      {action}
    </div>
  )
}

/** Loading / error wrapper for detail pages. */
export function DetailState({ error }: { error?: unknown }) {
  return error ? <ErrorState error={error} /> : <div className="space-y-4"><div className="h-20 animate-pulse rounded-xl bg-muted" /><LoadingRows rows={4} /></div>
}

/** Form section: title + description on the left, fields on the right (stacked on phones). */
export function FormSection({ title, description, children, aside }: { title: string; description?: ReactNode; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="surface">
      <div className="flex items-start justify-between gap-3 border-b px-5 py-3.5">
        <div>
          <h2 className="text-sm font-semibold">{title}</h2>
          {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
        </div>
        {aside}
      </div>
      <div className="space-y-4 p-5">{children}</div>
    </section>
  )
}

/** Form page: fields on the left, a sticky summary + submit on the right. */
export function FormLayout({ children, summary }: { children: ReactNode; summary: ReactNode }) {
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-5">{children}</div>
      <aside className="space-y-4 xl:sticky xl:top-20 xl:self-start">{summary}</aside>
    </div>
  )
}

export function Field({ label, hint, children, htmlFor }: { label: string; hint?: ReactNode; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="text-sm font-medium">{label}</label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

/**
 * A form that renders as a full page (header + fields + sticky summary) or
 * inside a drawer (compact header, one column, submit bar pinned at the
 * bottom). Forms are written once and opened either way.
 */
export function FormShell({
  mode,
  icon,
  kind,
  title,
  subtitle,
  back,
  summary,
  total,
  totalLabel = "Total",
  submitLabel,
  submitting,
  canSubmit,
  onSubmit,
  note,
  children,
}: {
  mode: "page" | "drawer"
  icon: LucideIcon
  kind: string
  title: string
  subtitle?: ReactNode
  back?: { href: string; label: string }
  summary?: ReactNode
  total?: string
  totalLabel?: string
  submitLabel: string
  submitting: boolean
  canSubmit: boolean
  onSubmit: () => void
  note?: ReactNode
  children: ReactNode
}) {
  const submit = (
    <button
      type="button"
      onClick={onSubmit}
      disabled={!canSubmit || submitting}
      className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground shadow-xs transition-all hover:bg-primary/90 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50"
    >
      {submitting ? "Sending…" : submitLabel}
    </button>
  )
  if (mode === "page") {
    return (
      <>
        <DetailHeader back={back} icon={icon} kind={kind} title={title} subtitle={subtitle} />
        <FormLayout
          summary={
            <>
              {summary}
              <section className="surface space-y-4 p-5">
                {total != null && <div className="flex items-baseline justify-between"><span className="text-sm text-muted-foreground">{totalLabel}</span><Amount value={total} className="text-2xl font-semibold" /></div>}
                <div className="[&>button]:w-full">{submit}</div>
                {note && <p className="text-xs text-muted-foreground">{note}</p>}
              </section>
            </>
          }
        >
          {children}
        </FormLayout>
      </>
    )
  }
  const Icon = icon
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-b px-6 pt-6 pb-4 pr-14">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="flex size-7 items-center justify-center rounded-lg bg-accent text-accent-foreground"><Icon className="size-3.5" /></span>
          <span className="font-medium text-foreground/80">{kind}</span>
        </div>
        <h2 className="mt-3 text-xl leading-snug font-semibold tracking-tight">{title}</h2>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto bg-muted/20 px-4 py-4 sm:px-6 [&_.surface]:shadow-none">
        {children}
        {summary}
        {note && <p className="px-1 text-xs text-muted-foreground">{note}</p>}
      </div>
      <div className="flex items-center justify-between gap-3 border-t bg-card px-6 py-4">
        {total != null ? <div><p className="text-xs text-muted-foreground">{totalLabel}</p><Amount value={total} className="text-lg font-semibold" /></div> : <span />}
        {submit}
      </div>
    </div>
  )
}
