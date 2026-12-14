"use client"

/** Incidents: serious problems run from start to finish, with one person in charge and a paper trail. */
import { Suspense, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { FlaskConical, Plus, ShieldAlert } from "lucide-react"
import { toast } from "sonner"
import { EmptyState, ErrorState, LoadingRows, PageHeader } from "@/components/common"
import { OpenIncidentDialog } from "@/components/pulse/open-incident"
import { IncidentSev, StageBadge } from "@/components/pulse/incident-bits"
import { rel } from "@/components/pulse/bits"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { errorMessage } from "@/lib/api-error"
import { pulse } from "@/lib/data"
import { P } from "@/lib/permissions"
import { useSession } from "@/lib/session"
import { cn } from "@/lib/utils"

const FILTERS = [{ id: "open", label: "Open" }, { id: "closed", label: "Closed" }, { id: "all", label: "All" }] as const

export default function Page() { return <Suspense><IncidentsPage /></Suspense> }

function IncidentsPage() {
  const sp = useSearchParams()
  const { can } = useSession()
  const [f, setF] = useState<(typeof FILTERS)[number]["id"]>(sp.get("status") === "closed" ? "closed" : sp.get("status") === "all" ? "all" : "open")
  const [text, setText] = useState("")
  const [opening, setOpening] = useState(sp.get("new") === "1")
  const [drill, setDrill] = useState(false)
  const q = useQuery({ queryKey: ["incidents", f, text], queryFn: () => pulse.incidents({ status: f === "all" ? undefined : f, q: text || undefined }), refetchInterval: 30_000 })
  return (
    <>
      <PageHeader title="Incidents" description="One record per serious problem: who is in charge, what happened, what was done, and what we learned. Outages and attacks are run the same way." actions={can(P.INCIDENTS) && <>
        <Button variant="outline" onClick={() => setDrill(true)}><FlaskConical /> Game day</Button>
        <Button onClick={() => setOpening(true)}><Plus /> Open an incident</Button>
      </>} />
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1.5" role="tablist">{FILTERS.map((x) => <button key={x.id} role="tab" aria-selected={f === x.id} onClick={() => setF(x.id)} className={cn("rounded-full px-3 py-1 text-sm ring-1", f === x.id ? "bg-primary text-primary-foreground ring-primary" : "ring-border hover:ring-primary/40")}>{x.label}</button>)}</div>
        <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Search by number or title" aria-label="Search incidents" className="ml-auto h-9 w-64" />
      </div>
      {q.error ? <ErrorState error={q.error} /> : !q.data ? <LoadingRows rows={5} /> : !q.data.length ? (
        <EmptyState icon={ShieldAlert} title={f === "open" ? "No open incidents" : "Nothing here"} description={f === "open" ? "When something serious happens, open an incident from here or from an alert." : "No incidents match."} />
      ) : (
        <div className="surface divide-y overflow-hidden">{q.data.map((i) => (
          <Link key={i.id} href={`/incidents/${i.id}`} className="flex flex-wrap items-center gap-3 px-5 py-3.5 transition-colors hover:bg-muted/50">
            <span className="w-20 font-mono text-xs text-muted-foreground">{i.ref}</span>
            <span className="min-w-0 flex-1"><span className="block truncate font-medium">{i.title}{i.drill && <span className="ml-2 rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">GAME DAY</span>}</span><span className="block truncate text-xs text-muted-foreground">{i.commander ? `${i.commander} in charge` : "No one in charge"} · opened {rel(i.openedAt)}{i.services.length ? ` · ${i.services.join(", ")}` : ""}</span></span>
            {i.tasks.open + i.tasks.done > 0 && <span className="text-xs tabular-nums text-muted-foreground">{i.tasks.done}/{i.tasks.open + i.tasks.done} tasks</span>}
            <IncidentSev s={i.severity} /><StageBadge s={i.status} />
          </Link>
        ))}</div>
      )}
      {opening && <OpenIncidentDialog onClose={() => setOpening(false)} />}
      {drill && <GameDay onClose={() => setDrill(false)} />}
    </>
  )
}

function GameDay({ onClose }: { onClose: () => void }) {
  const router = useRouter()
  const qc = useQueryClient()
  const pbs = useQuery({ queryKey: ["playbooks"], queryFn: () => pulse.playbooks() })
  const [key, setKey] = useState("")
  const go = useMutation({ mutationFn: () => pulse.startGameDay(key || pbs.data![0].key), onSuccess: (r) => { void qc.invalidateQueries({ queryKey: ["incidents"] }); toast.success("Game day started. Nothing here is real."); router.push(`/incidents/${r.id}`) }, onError: (e) => toast.error(errorMessage(e)) })
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Start a game day</DialogTitle><DialogDescription>A harmless practice incident. It uses a real playbook so the team can rehearse, but it raises no alerts, posts nothing to the status page, never reaches the board and is left out of the numbers.</DialogDescription></DialogHeader>
        <Select value={key || pbs.data?.[0]?.key} onValueChange={setKey}><SelectTrigger aria-label="Playbook to practise"><SelectValue placeholder="Choose a playbook" /></SelectTrigger><SelectContent>{pbs.data?.map((p) => <SelectItem key={p.key} value={p.key}>{p.title}</SelectItem>)}</SelectContent></Select>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={go.isPending || !pbs.data?.length} onClick={() => go.mutate()}><FlaskConical /> Start practice</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
