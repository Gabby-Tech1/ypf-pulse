"use client"

/** Alerts: outages, low credits, missed jobs and attacks, one per real problem. */
import { useState } from "react"
import Link from "next/link"
import { useQuery } from "@tanstack/react-query"
import { ShieldBan, Siren } from "lucide-react"
import { EmptyState, ErrorState, LoadingRows, PageHeader, ToneBadge } from "@/components/common"
import { rel, SEV } from "@/components/pulse/bits"
import { pulse } from "@/lib/data"
import { firstName } from "@/lib/mock/seed"
import { cn } from "@/lib/utils"

const FILTERS = [{ id: "open", label: "Open" }, { id: "health", label: "Health" }, { id: "security", label: "Security" }, { id: "closed", label: "Closed" }] as const

export default function AlertsPage() {
  const q = useQuery({ queryKey: ["alerts"], queryFn: () => pulse.alerts(), refetchInterval: 30_000 })
  const [f, setF] = useState<(typeof FILTERS)[number]["id"]>("open")
  if (q.error) return <ErrorState error={q.error} />
  if (!q.data) return <LoadingRows rows={6} />
  const list = q.data.filter((a) => (f === "closed" ? a.status === "closed" : a.status !== "closed" && (f === "open" || a.kind === f)))
  const count = (id: (typeof FILTERS)[number]["id"]) => q.data.filter((a) => (id === "closed" ? a.status === "closed" : a.status !== "closed" && (id === "open" || a.kind === id))).length
  return (
    <>
      <PageHeader title="Alerts" description="One alert per real problem, with what's already been done and what to check next. Critical ones also go to whoever is on call by SMS." />
      <div className="flex flex-wrap gap-1.5" role="tablist">{FILTERS.map((x) => <button key={x.id} role="tab" aria-selected={f === x.id} onClick={() => setF(x.id)} className={cn("rounded-full px-3 py-1 text-sm ring-1", f === x.id ? "bg-primary text-primary-foreground ring-primary" : "ring-border hover:ring-primary/40")}>{x.label} <span className="opacity-70">{count(x.id)}</span></button>)}</div>
      {list.length === 0 ? <EmptyState title={f === "closed" ? "Nothing closed yet" : "No open alerts"} description="Pulse is watching. You'll hear the moment something needs you." icon={Siren} /> : (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card">{list.map((a) => (
          <li key={a.id}><Link href={`/alerts/${a.id}`} className={cn("flex items-start gap-3 px-5 py-3.5 hover:bg-muted/40", a.status === "new" && a.severity === "critical" && "bg-red-500/5")}>
            <span className={cn("mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg", a.kind === "health" ? "bg-sky-500/10 text-sky-600" : "bg-violet-500/10 text-violet-600")}>{a.kind === "health" ? <Siren className="size-4" /> : <ShieldBan className="size-4" />}</span>
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{a.title}</span>
              <span className="line-clamp-1 text-sm text-muted-foreground">{a.summary}</span>
              <span className="text-xs text-muted-foreground">{a.kind === "health" ? "Health" : `Security · rule ${a.rule}`} · {a.count > 1 ? `${a.count} times · ` : ""}first {rel(a.firstAt)} · last {rel(a.lastAt)}</span>
            </span>
            <span className="flex flex-col items-end gap-1">
              <ToneBadge tone={SEV[a.severity].tone}>{SEV[a.severity].label}</ToneBadge>
              <span className="text-[11px] text-muted-foreground">{a.status === "new" ? "Not acknowledged" : a.status === "acknowledged" ? `${firstName(a.ackBy)} is on it` : a.verdict === "false_positive" ? "False alarm" : a.verdict === "benign" ? "Harmless" : "Handled"}</span>
            </span>
          </Link></li>
        ))}</ul>
      )}
    </>
  )
}
