"use client"

/** To do: everything waiting for you, from every part of Pulse, newest first. */
import Link from "next/link"
import { useQuery } from "@tanstack/react-query"
import { CheckCircle2 } from "lucide-react"
import { EmptyState, ErrorState, LoadingRows, PageHeader, ToneBadge } from "@/components/common"
import { rel } from "@/components/pulse/bits"
import { pulse } from "@/lib/data"

const LABEL: Record<string, string> = { ALERT: "Alert", FINDING: "Finding", CREDIT: "Credit", JOB: "Job", LEAVER: "Leaver", SUMMARY: "Board summary", RULE: "Rule change", INCIDENT: "Incident", INCIDENT_TASK: "Incident task", INCIDENT_REVIEW: "Review" }

export default function TodoPage() {
  const q = useQuery({ queryKey: ["tasks"], queryFn: () => pulse.tasks(), refetchInterval: 30_000 })
  return (
    <>
      <PageHeader title="To do" description="What is waiting for you: alerts to acknowledge, findings due, incidents you run, tasks given to you, reviews to write." />
      {q.error ? <ErrorState error={q.error} /> : !q.data ? <LoadingRows /> : !q.data.length ? <EmptyState icon={CheckCircle2} title="Nothing waiting for you" description="You're all caught up." /> : (
        <div className="surface divide-y overflow-hidden">{q.data.map((t) => (
          <Link key={t.id} href={t.href} className="flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-muted/50">
            <ToneBadge tone={t.tone} dot={false}>{LABEL[t.kind] ?? t.kind}</ToneBadge>
            <span className="min-w-0 flex-1"><span className="block truncate font-medium">{t.title}</span><span className="block truncate text-xs text-muted-foreground">{t.detail}</span></span>
            <span className="text-xs text-muted-foreground">{rel(t.at)}</span>
          </Link>
        ))}</div>
      )}
    </>
  )
}
