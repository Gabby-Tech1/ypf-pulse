"use client"

/** Board summary: one page a month in plain language. Numbers come from Pulse's data; GTAI drafts the words; the lead edits and publishes. */
import { useEffect, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Gauge, KeyRound, Printer } from "lucide-react"
import { toast } from "sonner"
import { EmptyState, ErrorState, LoadingRows, PageHeader, ToneBadge } from "@/components/common"
import { GtaiMark } from "@/components/floating-dock"
import { useStepUp } from "@/components/step-up"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { pulse } from "@/lib/data"
import { errorMessage, isStepUpError } from "@/lib/api-error"
import { nameOf } from "@/lib/mock/seed"
import { P } from "@/lib/permissions"
import type { BoardSummary } from "@/lib/pulse/types"
import { useSession } from "@/lib/session"
import { cn } from "@/lib/utils"

const LEVEL: Record<BoardSummary["riskLevel"], { tone: "good" | "info" | "warn" | "bad"; meaning: string }> = {
  Low: { tone: "good", meaning: "No serious weaknesses open; everything on track." },
  Guarded: { tone: "info", meaning: "A few high-risk items open, all on schedule." },
  Elevated: { tone: "warn", meaning: "A critical item open, or several high ones." },
  High: { tone: "bad", meaning: "Serious items open and overdue; needs attention." },
}
const month = (m: string) => new Date(`${m}-01T12:00:00`).toLocaleDateString("en-GB", { month: "long", year: "numeric" })
const METRICS: [string, string][] = [["uptime", "Uptime"], ["outages", "Outages"], ["criticalOpen", "Critical open"], ["highOpen", "High open"], ["onTime", "Fixed on time"], ["blocked", "Attacks blocked"], ["incidents", "Incidents"], ["devices", "Devices passing"]]

export default function SummaryPage() {
  const qc = useQueryClient()
  const { can } = useSession()
  const withStepUp = useStepUp()
  const q = useQuery({ queryKey: ["summaries"], queryFn: () => pulse.summaries() })
  const [text, setText] = useState("")
  const [pick, setPick] = useState<string | null>(null)
  useEffect(() => { if (q.data?.current && !text) setText(q.data.current.text) }, [q.data, text])
  const publish = useMutation({ mutationFn: () => withStepUp(() => pulse.publishSummary(text), "Publish the board summary"), onSuccess: () => { toast.success("Published. Board members have been told."); void qc.invalidateQueries({ queryKey: ["summaries"] }) }, onError: (e) => { if (!isStepUpError(e)) toast.error(errorMessage(e)) } })
  if (q.error) return <ErrorState error={q.error} />
  if (!q.data) return <LoadingRows rows={6} />
  const all = [...(q.data.current && !q.data.list.some((x) => x.month === q.data.current!.month) ? [q.data.current] : []), ...q.data.list]
  const shown = all.find((x) => x.month === pick) ?? all[0]
  if (!shown) return <><PageHeader title="Board summary" /><EmptyState title="No summary published yet" description="The first one arrives at the start of next month." icon={Gauge} /></>
  const isDraft = !shown.publishedAt
  return (
    <>
      <PageHeader title="Board summary" description="How reliable and how safe YPF's systems are, one page a month, with no jargon." actions={<>
        {all.length > 1 && <div className="flex rounded-lg border p-0.5">{all.map((x) => <button key={x.month} onClick={() => setPick(x.month)} className={cn("rounded-md px-3 py-1 text-sm", shown.month === x.month ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>{month(x.month)}{!x.publishedAt && " (draft)"}</button>)}</div>}
        <Button variant="outline" size="sm" onClick={() => window.print()}><Printer /> Print</Button>
      </>} />
      <article className="mx-auto w-full max-w-3xl space-y-5 rounded-2xl border bg-card p-6 sm:p-8 print:border-0 print:shadow-none">
        <header className="flex flex-wrap items-center gap-3 border-b pb-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" className="size-10 rounded-full" />
          <div className="mr-auto"><p className="text-xs text-muted-foreground">YPF Pulse · for the Management Board</p><h2 className="text-xl font-semibold">{month(shown.month)}</h2></div>
          <div className="text-right"><p className="text-xs text-muted-foreground">Risk level</p><ToneBadge tone={LEVEL[shown.riskLevel].tone} className="text-sm">{shown.riskLevel}</ToneBadge></div>
        </header>
        <p className="text-sm text-muted-foreground">{LEVEL[shown.riskLevel].meaning}</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{METRICS.map(([k, label]) => <div key={k} className="rounded-xl bg-muted/50 p-3"><p className="text-[11px] text-muted-foreground">{label}</p><p className="text-lg font-semibold tabular-nums">{typeof shown.metrics[k] === "number" ? (shown.metrics[k] as number).toLocaleString() : shown.metrics[k]}</p></div>)}</div>
        {isDraft && can(P.SUMMARY_PUBLISH) ? (
          <div className="space-y-2 print:hidden">
            <p className="flex items-center gap-2 text-sm font-medium"><GtaiMark className="size-5" animated={false} /> Draft by GTAI from the numbers above. Edit it, then publish.</p>
            <Textarea rows={12} value={text} onChange={(e) => setText(e.target.value)} aria-label="Summary text" />
            <div className="flex justify-end"><Button disabled={publish.isPending} onClick={() => publish.mutate()}><KeyRound /> Publish to the board</Button></div>
          </div>
        ) : (
          <div className="space-y-3 text-[15px] leading-relaxed">{shown.text.split("\n").filter((l) => l.trim()).map((l, i) => <p key={i}>{l.split(/(\*\*[^*]+\*\*)/g).map((x, j) => (x.startsWith("**") ? <strong key={j}>{x.slice(2, -2)}</strong> : x))}</p>)}</div>
        )}
        <footer className="border-t pt-3 text-xs text-muted-foreground">{shown.publishedAt ? `Published by ${nameOf(shown.publishedBy)} on ${new Date(shown.publishedAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}.` : "Draft: not yet sent to the board."} Figures come from YPF Pulse; the wording was drafted with AI and approved by a person.</footer>
      </article>
    </>
  )
}
