"use client"

/** Status page: what staff see when something is wrong. Posts are written by a person and never include technical detail. */
import { Suspense, useEffect, useState } from "react"
import { useSearchParams } from "next/navigation"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { CheckCircle2, Megaphone, Plus } from "lucide-react"
import { toast } from "sonner"
import { ErrorState, LoadingRows, PageHeader, ToneBadge } from "@/components/common"
import { Field } from "@/components/kit/detail"
import { rel, StateDot, STATE } from "@/components/pulse/bits"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { pulse } from "@/lib/data"
import { errorMessage } from "@/lib/api-error"
import { firstName } from "@/lib/mock/seed"
import { P } from "@/lib/permissions"
import type { StatusPost } from "@/lib/pulse/types"
import { useSession } from "@/lib/session"
import { cn } from "@/lib/utils"

const PSTATE: Record<StatusPost["state"], { label: string; tone: "bad" | "warn" | "info" | "good" }> = { investigating: { label: "Investigating", tone: "bad" }, identified: { label: "Cause found", tone: "warn" }, monitoring: { label: "Fixed, watching", tone: "info" }, resolved: { label: "Resolved", tone: "good" } }

export default function Page() { return <Suspense><StatusPage /></Suspense> }

function StatusPage() {
  const sp = useSearchParams()
  const { can } = useSession()
  const q = useQuery({ queryKey: ["services"], queryFn: () => pulse.services() })
  const [compose, setCompose] = useState<{ post?: StatusPost; service?: string } | null>(null)
  useEffect(() => { if (sp.get("new")) setCompose({ service: sp.get("service") ?? undefined }) }, [sp])
  if (q.error) return <ErrorState error={q.error} />
  if (!q.data) return <LoadingRows rows={6} />
  const { services, posts } = q.data
  const visible = services.filter((s) => s.kind === "web" || s.kind === "api")
  const live = posts.filter((p) => p.state !== "resolved")
  const allOk = visible.every((s) => s.state === "up")
  return (
    <>
      <PageHeader title="Status page" description="What every member of staff sees at status.ypfafrica.org. Keep it plain: what's affected, that you're on it, and when it's fixed." actions={can(P.STATUS_POST) && <Button onClick={() => setCompose({})}><Plus /> New update</Button>} />
      <div className="mx-auto w-full max-w-2xl space-y-4 rounded-2xl border bg-muted/20 p-4 sm:p-6">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Preview: what staff see</p>
        <div className={cn("flex items-center gap-3 rounded-xl p-4 text-white", allOk && !live.length ? "bg-emerald-600" : visible.some((s) => s.state === "down") ? "bg-red-600" : "bg-amber-600")}>
          {allOk && !live.length ? <CheckCircle2 className="size-6" /> : <Megaphone className="size-6" />}
          <p className="text-lg font-semibold">{allOk && !live.length ? "All YPF systems are working" : live[0]?.title ?? "Some systems are having problems"}</p>
        </div>
        {live.map((p) => <PostCard key={p.id} p={p} services={services} onUpdate={can(P.STATUS_POST) ? () => setCompose({ post: p }) : undefined} />)}
        <ul className="divide-y rounded-xl border bg-card">{visible.map((s) => <li key={s.id} className="flex items-center gap-3 px-4 py-3 text-sm"><StateDot state={s.state} /><span className="flex-1 font-medium">{s.name === "YPF API" ? "Sign-in and data (all apps)" : s.name}</span><span className={cn("text-sm", s.state === "up" ? "text-emerald-600" : s.state === "down" ? "text-red-600" : "text-amber-600")}>{s.state === "up" ? "Working" : s.state === "down" ? "Unavailable" : s.state === "degraded" ? "Slow" : "Maintenance"}</span></li>)}</ul>
        <div className="space-y-2"><p className="text-sm font-semibold">Recent</p>{posts.some((p) => p.state === "resolved") ? posts.filter((p) => p.state === "resolved").map((p) => <PostCard key={p.id} p={p} services={services} />) : <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">Nothing has been posted and closed yet. Resolved updates will stay here for staff to read.</p>}</div>
      </div>
      {compose && <Compose initial={compose} services={visible} onClose={() => setCompose(null)} />}
    </>
  )
}

function PostCard({ p, services, onUpdate }: { p: StatusPost; services: { id: string; name: string; state: keyof typeof STATE }[]; onUpdate?: () => void }) {
  return (
    <article className="space-y-2 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center gap-2"><p className="mr-auto font-semibold">{p.title}</p><ToneBadge tone={PSTATE[p.state].tone}>{PSTATE[p.state].label}</ToneBadge></div>
      <p className="text-xs text-muted-foreground">Affects {p.services.map((id) => services.find((s) => s.id === id)?.name).join(", ")}</p>
      <ol className="space-y-2 border-l pl-3 text-sm">
        {[...p.updates].reverse().map((u, i) => <li key={i}><p><span className="font-medium">{PSTATE[u.state].label}</span> · {u.body}</p><p className="text-[11px] text-muted-foreground">{rel(u.at)} · {firstName(u.by)}</p></li>)}
        <li><p><span className="font-medium">Posted</span> · {p.body}</p><p className="text-[11px] text-muted-foreground">{rel(p.at)} · {firstName(p.by)}</p></li>
      </ol>
      {onUpdate && <Button size="sm" variant="outline" onClick={onUpdate}>Post an update</Button>}
    </article>
  )
}

function Compose({ initial, services, onClose }: { initial: { post?: StatusPost; service?: string }; services: { id: string; name: string }[]; onClose: () => void }) {
  const qc = useQueryClient()
  const post = initial.post
  const [title, setTitle] = useState("")
  const [state, setState] = useState<StatusPost["state"]>(post ? "monitoring" : "investigating")
  const [picked, setPicked] = useState<string[]>(initial.service ? [initial.service] : [])
  const [body, setBody] = useState("")
  const [isPublic, setIsPublic] = useState(false)
  const name = services.find((s) => s.id === picked[0])?.name
  const go = useMutation({ mutationFn: () => pulse.postStatus({ title: title || `${name ?? "A YPF system"} is having problems`, state, services: picked, body, public: isPublic }, post?.id), onSuccess: () => { toast.success("Status page updated"); void qc.invalidateQueries({ queryKey: ["services"] }); void qc.invalidateQueries({ queryKey: ["overview"] }); onClose() }, onError: (e) => toast.error(errorMessage(e)) })
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>{post ? `Update: ${post.title}` : "New status update"}</DialogTitle><DialogDescription>Plain words for staff. No addresses, error messages or versions.</DialogDescription></DialogHeader>
        <div className="space-y-3">
          {!post && <>
            <div className="space-y-1.5"><p className="text-sm font-medium">What&apos;s affected</p><div className="flex flex-wrap gap-1.5">{services.map((s) => { const on = picked.includes(s.id); return <button key={s.id} type="button" onClick={() => setPicked(on ? picked.filter((x) => x !== s.id) : [...picked, s.id])} className={cn("rounded-full px-3 py-1 text-sm ring-1", on ? "bg-primary text-primary-foreground ring-primary" : "ring-border")}>{s.name}</button> })}</div></div>
            <Field label="Title" htmlFor="sp-t"><Input id="sp-t" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={`${name ?? "UMS"} is unavailable`} /></Field>
          </>}
          <div className="space-y-1.5"><p className="text-sm font-medium">Where it stands</p><div className="flex flex-wrap gap-1.5">{(Object.keys(PSTATE) as StatusPost["state"][]).map((k) => <button key={k} type="button" onClick={() => setState(k)} className={cn("rounded-full px-3 py-1 text-sm ring-1", state === k ? "bg-primary text-primary-foreground ring-primary" : "ring-border")}>{PSTATE[k].label}</button>)}</div></div>
          {!post && <label className="flex items-center justify-between rounded-lg border p-3 text-sm">Also show on the public status page<Switch checked={isPublic} onCheckedChange={setIsPublic} /></label>}
          <Field label="Message" htmlFor="sp-b"><Textarea id="sp-b" rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder={state === "resolved" ? "Fixed. Everything is working normally again." : "We're on it. Finance, People and Studio are working normally."} /></Field>
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={go.isPending || (!post && !picked.length)} onClick={() => go.mutate()}>Publish</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
