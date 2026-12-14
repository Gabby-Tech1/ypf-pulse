"use client"

/**
 * Defence screens that only exist against the real backend (there is nothing to demo): the 7-day replay of a detection
 * rule, who holds sensitive roles, quarterly access reviews, and an attack timeline for one address or account.
 */
import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { History, KeyRound, Search } from "lucide-react"
import { toast } from "sonner"
import { LoadingRows, ToneBadge } from "@/components/common"
import { rel, Section, when } from "@/components/pulse/bits"
import { useStepUp } from "@/components/step-up"
import { Field } from "@/components/kit/detail"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { DATA_SOURCE } from "@/lib/data"
import { defenceExtras as api } from "@/lib/api/pulse/defence"
import { errorMessage, isStepUpError } from "@/lib/api-error"
import { P } from "@/lib/permissions"
import { useSession } from "@/lib/session"

const live = DATA_SOURCE === "api"

/** "Replay 7 days": what a rule would have matched, before anyone switches it on. */
export function RuleReplay({ ruleKey }: { ruleKey: string }) {
  const [open, setOpen] = useState(false)
  const q = useQuery({ queryKey: ["replay", ruleKey], queryFn: () => api.simulateRule(ruleKey), enabled: open && live })
  if (!live) return null
  const s = q.data
  return (
    <>
      <Button size="sm" variant="ghost" className="h-7" onClick={() => setOpen(true)}><History /> Replay 7 days</Button>
      {open && (
        <Dialog open onOpenChange={(v) => !v && setOpen(false)}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader><DialogTitle>What {ruleKey} would have matched</DialogTitle><DialogDescription>Over the last 7 days of what Pulse recorded. Nothing was blocked or alerted by this replay.</DialogDescription></DialogHeader>
            {q.error ? <p className="text-sm text-red-600">{errorMessage(q.error)}</p> : !s ? <LoadingRows rows={3} /> : (
              <div className="space-y-3 text-sm">
                <p><strong>{s.total}</strong> match{s.total === 1 ? "" : "es"}{s.wouldAct ? <>, <strong>{s.wouldAct}</strong> where it would act on a real address or account</> : ""}.</p>
                {s.note && <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">{s.note}</p>}
                {s.subjects.length > 0 && <ul className="divide-y rounded-lg border">{s.subjects.map((x) => <li key={x.subject} className="flex items-center gap-2 px-3 py-2"><span className="min-w-0 flex-1 truncate font-mono text-xs">{x.subject}</span><span className="text-xs text-muted-foreground">{x.count}× · {when(x.firstAt)}</span>{x.actionable && <ToneBadge tone="warn" dot={false}>would act</ToneBadge>}</li>)}</ul>}
              </div>
            )}
            <DialogFooter><Button variant="outline" onClick={() => setOpen(false)}>Close</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}

const FLAG: Record<string, string> = { no_mfa: "No two-step sign-in", dormant: "Dormant", expired_grant: "Expired grant still active", many_roles: "Many sensitive roles", sod: "Conflicting roles" }

/** Everyone holding a sensitive role across the YPF apps, with the gaps to chase. */
export function SensitiveAccess() {
  const { can } = useSession()
  const q = useQuery({ queryKey: ["holders"], queryFn: () => api.accessHolders(), enabled: live && can(P.ACCESS) })
  if (!live || !can(P.ACCESS)) return null
  if (!q.data) return q.error ? <p className="text-sm text-red-600">{errorMessage(q.error)}</p> : <LoadingRows rows={3} />
  const { holders, summary, note } = q.data
  return (
    <Section title="Who holds sensitive roles" description={`${summary.people} people · ${summary.noMfa} without two-step sign-in · ${summary.dormant} dormant · ${summary.sodConflicts} role conflicts · ${summary.expiredGrants} expired but active`}>
      <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-sm">
        <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="px-5 py-2 font-medium">Person</th><th className="font-medium">Sensitive roles</th><th className="font-medium">Last sign-in</th><th className="pr-5 font-medium">To check</th></tr></thead>
        <tbody className="divide-y">{holders.map((h) => (
          <tr key={h.id}><td className="px-5 py-2.5 font-medium">{h.name}</td><td className="py-2 text-xs">{h.roles.map((r) => r.label).join(", ")}</td><td className="text-xs text-muted-foreground">{h.lastSignIn ? rel(h.lastSignIn) : "never"}</td><td className="pr-5"><span className="flex flex-wrap gap-1">{h.flags.map((f) => <ToneBadge key={f} tone={f === "no_mfa" || f === "sod" ? "bad" : "warn"} dot={false}>{FLAG[f] ?? f}</ToneBadge>)}</span></td></tr>
        ))}</tbody>
      </table></div>
      <p className="px-5 py-3 text-xs text-muted-foreground">{note}</p>
    </Section>
  )
}

/** Quarterly review campaigns: keep or remove each grant; closing applies the removals. */
export function AccessReviews() {
  const qc = useQueryClient()
  const { can } = useSession()
  const withStepUp = useStepUp()
  const [openId, setOpenId] = useState<string | null>(null)
  const [title, setTitle] = useState("")
  const list = useQuery({ queryKey: ["reviews"], queryFn: () => api.reviews(), enabled: live && can(P.ACCESS) })
  const detail = useQuery({ queryKey: ["review", openId], queryFn: () => api.review(openId!), enabled: !!openId })
  const refresh = () => { void qc.invalidateQueries({ queryKey: ["reviews"] }); void qc.invalidateQueries({ queryKey: ["review"] }); void qc.invalidateQueries({ queryKey: ["holders"] }) }
  const fail = (e: unknown) => { if (!isStepUpError(e)) toast.error(errorMessage(e)) }
  const start = useMutation({ mutationFn: () => api.openReview(title, 14), onSuccess: (r) => { setTitle(""); setOpenId(r.id); refresh() }, onError: fail })
  const decide = useMutation({ mutationFn: (v: { id: string; d: "keep" | "remove"; note: string }) => api.decideReviewItem(v.id, v.d, v.note), onSuccess: refresh, onError: fail })
  const close = useMutation({ mutationFn: (id: string) => withStepUp(() => api.closeReview(id), "Close the access review"), onSuccess: (r) => { toast.success(`Review closed. ${r.removed} role${r.removed === 1 ? "" : "s"} removed.`); refresh() }, onError: fail })
  if (!live || !can(P.ACCESS)) return null
  const hasOpen = list.data?.some((r) => r.status === "open")
  return (
    <Section title={<span className="flex items-center gap-2"><KeyRound className="size-4" /> Access reviews</span>} description="Each quarter, keep or remove every sensitive role. Closing the review removes the ones you marked, through the platform, with the PIN.">
      <div className="space-y-3 p-5">
        {!hasOpen && <div className="flex gap-2"><Input aria-label="Review name" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Q1 2027 access review" /><Button disabled={title.trim().length < 4 || start.isPending} onClick={() => start.mutate()}>Start review</Button></div>}
        {list.data?.map((r) => (
          <div key={r.id} className="rounded-xl border">
            <button className="flex w-full flex-wrap items-center gap-2 px-4 py-3 text-left" onClick={() => setOpenId(openId === r.id ? null : r.id)}><span className="mr-auto font-medium">{r.title}</span><ToneBadge tone={r.status === "closed" ? "good" : r.overdue ? "bad" : "info"} dot={false}>{r.status === "closed" ? "Closed" : r.overdue ? "Overdue" : "Open"}</ToneBadge><span className="text-xs text-muted-foreground">{r.decided}/{r.total} decided · due {when(r.dueAt)}</span></button>
            {openId === r.id && detail.data && (
              <div className="space-y-2 border-t p-4">
                <ul className="divide-y text-sm">{detail.data.items.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center gap-2 py-2"><span className="min-w-0 flex-1"><span className="font-medium">{i.person}</span> · {i.label}{i.mfa === false && <span className="ml-2 text-xs text-red-600">no two-step</span>}</span>
                    {r.status === "open" ? <><Button size="sm" variant={i.decision === "keep" ? "default" : "outline"} className="h-7" onClick={() => decide.mutate({ id: i.id, d: "keep", note: "" })}>Keep</Button><Button size="sm" variant={i.decision === "remove" ? "destructive" : "outline"} className="h-7" onClick={() => { const note = window.prompt(`Why remove ${i.label} from ${i.person}?`) ; if (note) decide.mutate({ id: i.id, d: "remove", note }) }}>Remove</Button></> : <ToneBadge tone={i.decision === "remove" ? "warn" : "good"} dot={false}>{i.decision === "remove" ? (i.applied ? "Removed" : "Remove") : i.decision === "keep" ? "Kept" : "Not decided"}</ToneBadge>}
                  </li>
                ))}</ul>
                {r.status === "open" && <Button disabled={close.isPending} onClick={() => close.mutate(r.id)}><KeyRound /> Close review with PIN</Button>}
              </div>
            )}
          </div>
        ))}
      </div>
    </Section>
  )
}

/** Everything known about one address or account, oldest first. */
export function AttackTimeline({ kind, subject }: { kind: "ip" | "account"; subject: string }) {
  const q = useQuery({ queryKey: ["timeline", kind, subject], queryFn: () => api.timeline(kind, subject), enabled: live, retry: false })
  if (!live || q.isError) return null
  return (
    <Section title={<span className="flex items-center gap-2"><Search className="size-4" /> Attack timeline</span>} description={`Everything Pulse recorded about ${subject} in the last 7 days`}>
      {!q.data ? <LoadingRows rows={2} /> : q.data.events.length === 0 ? <p className="p-5 text-sm text-muted-foreground">Nothing else recorded.</p> : (
        <ul className="divide-y text-sm">{q.data.events.map((e, i) => <li key={i} className="flex flex-wrap items-baseline gap-2 px-5 py-2"><span className="w-28 shrink-0 text-xs text-muted-foreground">{when(e.at)}</span><ToneBadge tone={e.tone} dot={false}>{e.title}</ToneBadge><span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{e.detail}</span></li>)}</ul>
      )}
    </Section>
  )
}
