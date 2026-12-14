"use client"

/** Posture: how YPF is doing, from what each part of Pulse really measured, each figure labelled with where it came from. */
import Link from "next/link"
import { useQuery } from "@tanstack/react-query"
import { Gauge } from "lucide-react"
import { ErrorState, LoadingRows, PageHeader, ToneBadge } from "@/components/common"
import { Callout } from "@/components/kit/detail"
import { Section } from "@/components/pulse/bits"
import { pulse } from "@/lib/data"
import type { PostureFact } from "@/lib/pulse/respond-types"
import type { Tone } from "@/lib/pulse/types"
import { cn } from "@/lib/utils"

const TONE: Record<PostureFact["status"], Tone> = { good: "good", warn: "warn", bad: "bad", unknown: "muted" }
const GROUPS: { title: string; blurb: string; keys: string[] }[] = [
  { title: "Security", blurb: "Weaknesses and how fast we fix them", keys: ["security_score", "open_critical", "open_high", "overdue", "sla_compliance", "mttr_days", "scan_coverage"] },
  { title: "Reliability", blurb: "Are the apps up, and is the data safe?", keys: ["uptime_30d", "uptime_target", "outages_30d", "backup_age_h", "restore_drill_days", "certs_expiring", "integrity_failures"] },
  { title: "People and devices", blurb: "Accounts and devices", keys: ["mfa_coverage", "devices_passing"] },
  { title: "Response", blurb: "How we handle serious problems", keys: ["incidents_open", "incidents_90d", "mttd_hours", "mttr_hours", "reviews_pending", "last_game_day_days", "attacks_blocked_30d"] },
]
const show = (f: PostureFact) => (f.value === null ? "Not measured" : `${typeof f.value === "number" ? f.value.toLocaleString("en-GB") : f.value}${f.unit ? (f.unit.startsWith("/") || f.unit === "%" ? f.unit : ` ${f.unit}`) : ""}`)

export default function PosturePage() {
  const q = useQuery({ queryKey: ["posture-facts"], queryFn: () => pulse.postureFacts(), refetchInterval: 60_000 })
  if (q.error) return <ErrorState error={q.error} />
  if (!q.data) return <LoadingRows rows={6} />
  const { facts, sources } = q.data
  const known = new Set(GROUPS.flatMap((g) => g.keys))
  const groups = [...GROUPS, { title: "Other", blurb: "Added by other parts of Pulse", keys: facts.filter((f) => !known.has(f.key)).map((f) => f.key) }]
  const down = sources.filter((s) => !s.connected)
  const score = facts.find((f) => f.key === "security_score")
  return (
    <>
      <PageHeader title="Posture" description="One page for how safe and reliable YPF is right now. Every figure was measured by Pulse and says where it came from; a figure nobody measured says so instead of guessing." />
      {down.length > 0 && <Callout tone="warn" title="Some sources couldn't be read">{down.map((s) => s.label).join(", ")}. Their figures are missing below.</Callout>}
      {score && score.value !== null && <div className="surface flex flex-wrap items-center gap-5 p-5"><Gauge className="size-8 text-primary" /><div><p className="text-xs text-muted-foreground">Security posture</p><p className="text-4xl font-semibold tabular-nums">{show(score)}</p></div><p className="max-w-xl text-sm text-muted-foreground">{score.detail ?? "Worked out from open weaknesses, how overdue they are and how much we scan."} <span className="text-xs">Source: {score.source}</span></p></div>}
      <div className="grid gap-4 lg:grid-cols-2">{groups.filter((g) => facts.some((f) => g.keys.includes(f.key))).map((g) => (
        <Section key={g.title} title={g.title} description={g.blurb}>
          <ul className="divide-y">{facts.filter((f) => g.keys.includes(f.key)).map((f) => (
            <li key={f.key} className="flex items-center gap-3 px-5 py-3 text-sm">
              <span className="min-w-0 flex-1">{f.href ? <Link href={f.href} className="hover:underline">{f.label}</Link> : f.label}<span className="block text-[11px] text-muted-foreground">From: {f.source}{f.detail ? ` · ${f.detail}` : ""}</span></span>
              <span className={cn("font-semibold tabular-nums", f.value === null && "text-xs font-normal text-muted-foreground")}>{show(f)}</span>
              <ToneBadge tone={TONE[f.status]} dot={false}>{f.status === "unknown" ? "n/a" : f.status === "good" ? "Good" : f.status === "warn" ? "Watch" : "Act"}</ToneBadge>
            </li>
          ))}</ul>
        </Section>
      ))}</div>
      <Section title="Where this comes from" description="The parts of Pulse that report in">
        <ul className="divide-y">{sources.map((s) => <li key={s.key} className="flex items-center gap-3 px-5 py-2.5 text-sm"><span className="flex-1">{s.label}</span><ToneBadge tone={s.connected ? "good" : "bad"}>{s.connected ? "Reporting" : s.error ?? "Not connected"}</ToneBadge></li>)}</ul>
      </Section>
    </>
  )
}
