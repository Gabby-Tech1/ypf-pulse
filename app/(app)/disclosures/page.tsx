"use client"

/** Weaknesses reported from outside through the public form. A person reads each one and decides. */
import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Mail } from "lucide-react"
import { toast } from "sonner"
import { EmptyState, ErrorState, LoadingRows, PageHeader, ToneBadge } from "@/components/common"
import { Callout } from "@/components/kit/detail"
import { rel } from "@/components/pulse/bits"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { errorMessage } from "@/lib/api-error"
import { pulse } from "@/lib/data"
import type { Disclosure } from "@/lib/pulse/respond-types"

const STATUS: Record<Disclosure["status"], { label: string; tone: "warn" | "info" | "good" | "muted" }> = { new: { label: "New", tone: "warn" }, triaged: { label: "Looked at", tone: "info" }, finding: { label: "Became a finding", tone: "good" }, dismissed: { label: "Not a problem", tone: "muted" } }

export default function DisclosuresPage() {
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ["disclosures"], queryFn: () => pulse.disclosures() })
  const [note, setNote] = useState<Record<string, string>>({})
  const go = useMutation({ mutationFn: (v: { id: string; action: "triage" | "dismiss" | "finding" }) => pulse.handleDisclosure(v.id, v.action, note[v.id]), onSuccess: (r) => { toast.success(r.findingRef ? `Finding ${r.findingRef} created` : "Saved"); void qc.invalidateQueries({ queryKey: ["disclosures"] }) }, onError: (e) => toast.error(errorMessage(e)) })
  if (q.error) return <ErrorState error={q.error} />
  if (!q.data) return <LoadingRows rows={4} />
  return (
    <>
      <PageHeader title="Reports from outside" description="People who find a weakness tell us through the form on our website (see security.txt). Read each one, thank the reporter if they left contact details, and decide: a real finding, or not a problem." />
      <Callout tone="info" title="How reports reach you">The form posts to <span className="font-mono">/api/v1/pulse-public/disclosure</span> and <span className="font-mono">/api/v1/pulse-public/security.txt</span> serves the standard file. We keep the report and, only if the reporter chose, how to reach them. Never their address.</Callout>
      {!q.data.length ? <EmptyState icon={Mail} title="No reports yet" description="Reports from the public form appear here." /> : (
        <div className="space-y-3">{q.data.map((d) => (
          <article key={d.id} className="surface space-y-2 p-5">
            <div className="flex flex-wrap items-center gap-2"><span className="font-mono text-xs text-muted-foreground">{d.ref}</span><h2 className="mr-auto font-semibold">{d.subject}</h2><ToneBadge tone={STATUS[d.status].tone} dot={false}>{STATUS[d.status].label}</ToneBadge></div>
            <p className="text-sm whitespace-pre-line">{d.description}</p>
            <p className="text-xs text-muted-foreground">Where: {d.affected || "not said"} · received {rel(d.receivedAt)} · contact: {d.contact ?? "none given"}{d.handledBy ? ` · handled by ${d.handledBy}` : ""}{d.findingRef ? ` · ${d.findingRef}` : ""}{d.note ? ` · “${d.note}”` : ""}</p>
            {(d.status === "new" || d.status === "triaged") && <div className="flex flex-wrap gap-2 pt-1"><Input className="min-w-48 flex-1" value={note[d.id] ?? ""} onChange={(e) => setNote((n) => ({ ...n, [d.id]: e.target.value }))} placeholder="Note (optional)" aria-label="Note" />
              {d.status === "new" && <Button variant="outline" disabled={go.isPending} onClick={() => go.mutate({ id: d.id, action: "triage" })}>Mark as looked at</Button>}
              <Button disabled={go.isPending} onClick={() => go.mutate({ id: d.id, action: "finding" })}>Make it a finding</Button><Button variant="ghost" disabled={go.isPending} onClick={() => go.mutate({ id: d.id, action: "dismiss" })}>Not a problem</Button></div>}
          </article>
        ))}</div>
      )}
    </>
  )
}
