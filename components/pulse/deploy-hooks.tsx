"use client"

/** CI deploy hooks (API mode): one secret per app and environment, shown once, with the GitHub Actions step to add to the repo. */
import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { KeyRound, Plus, RefreshCw } from "lucide-react"
import { toast } from "sonner"
import { EmptyState, ToneBadge } from "@/components/common"
import { Field } from "@/components/kit/detail"
import { rel } from "@/components/pulse/bits"
import { CopyBlock, SecretDialog } from "@/components/pulse/secret-reveal"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { API_URL } from "@/lib/api/http"
import { errorMessage } from "@/lib/api-error"
import type { RunAdmin } from "@/lib/api/pulse/runAdmin"
import { githubDeployStep } from "@/lib/pulse/snippets"

const APPS = ["UMS", "Website", "Finance", "People", "Studio", "Pulse", "Platform"]
const ENVS = ["production", "staging"]

export function DeployHooksDialog({ admin, onClose }: { admin: RunAdmin; onClose: () => void }) {
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ["deploy-hooks"], queryFn: () => admin.deployHooks() })
  const [app, setApp] = useState("Finance")
  const [env, setEnv] = useState("production")
  const [made, setMade] = useState<{ app: string; env: string; secret: string; rotated: boolean } | null>(null)
  const [snippet, setSnippet] = useState<{ app: string; env: string } | null>(null)
  const exists = q.data?.some((h) => h.app === app && h.env === env)
  const go = useMutation({
    mutationFn: () => admin.createDeployHook(app, env),
    onSuccess: (r) => { void qc.invalidateQueries({ queryKey: ["deploy-hooks"] }); setMade(r) },
    onError: (e) => toast.error(errorMessage(e)),
  })
  if (made) return <SecretDialog title={made.rotated ? `New secret for ${made.app} (${made.env})` : `Deploy hook ready for ${made.app} (${made.env})`} description="Add it to the repository as a secret, then add the step below to the deploy workflow. Until then no release is recorded." secret={made.secret} secretLabel="Secret (repository secret PULSE_DEPLOY_SECRET)" extras={[{ label: "GitHub Actions step", value: githubDeployStep(API_URL, made.app, made.env) }]} onClose={() => setMade(null)} />
  if (snippet) return (
    <Dialog open onOpenChange={(o) => !o && setSnippet(null)}>
      <DialogContent className="sm:max-w-2xl"><DialogHeader><DialogTitle>GitHub Actions step: {snippet.app} ({snippet.env})</DialogTitle><DialogDescription>Add it to the deploy workflow. The secret is the one Pulse showed when the hook was made; if it is lost, make a new one.</DialogDescription></DialogHeader><CopyBlock label="Workflow step" value={githubDeployStep(API_URL, snippet.app, snippet.env)} /><DialogFooter><Button onClick={() => setSnippet(null)}>Back</Button></DialogFooter></DialogContent>
    </Dialog>
  )
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader><DialogTitle className="flex items-center gap-2"><KeyRound className="size-4" /> CI deploy hooks</DialogTitle><DialogDescription>Each release is recorded when the repository&apos;s deploy workflow tells Pulse, signed with a secret that belongs to one app and environment.</DialogDescription></DialogHeader>
        <div className="space-y-4">
          {q.data && q.data.length === 0 && <EmptyState title="No deploy hooks yet" description="Make one for each app and environment you deploy, then add the step to its workflow." icon={KeyRound} />}
          {q.data && q.data.length > 0 && <ul className="divide-y rounded-xl border text-sm">{q.data.map((h) => (
            <li key={`${h.app}:${h.env}`} className="flex flex-wrap items-center gap-3 px-4 py-2.5"><span className="min-w-0 flex-1"><span className="block font-medium">{h.app} · {h.env}</span><span className="text-xs text-muted-foreground">{h.lastUsedAt ? `Last release recorded ${rel(h.lastUsedAt)}` : "No release recorded yet"}{h.rotatedAt ? ` · secret changed ${rel(h.rotatedAt)}` : ""}</span></span>{!h.lastUsedAt && <ToneBadge tone="warn" dot={false}>Waiting for first release</ToneBadge>}<Button size="sm" variant="ghost" onClick={() => setSnippet({ app: h.app, env: h.env })}>Workflow step</Button><Button size="sm" variant="outline" onClick={() => { setApp(h.app); setEnv(h.env) }}><RefreshCw /> New secret</Button></li>
          ))}</ul>}
          <div className="grid items-end gap-3 rounded-xl border bg-muted/30 p-4 sm:grid-cols-[1fr_1fr_auto]">
            <Field label="App" htmlFor="dh-a"><Select value={app} onValueChange={setApp}><SelectTrigger id="dh-a" className="w-full"><SelectValue /></SelectTrigger><SelectContent>{APPS.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}</SelectContent></Select></Field>
            <Field label="Environment" htmlFor="dh-e"><Select value={env} onValueChange={setEnv}><SelectTrigger id="dh-e" className="w-full"><SelectValue /></SelectTrigger><SelectContent>{ENVS.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}</SelectContent></Select></Field>
            <Button disabled={go.isPending} onClick={() => go.mutate()}>{exists ? <RefreshCw /> : <Plus />}{exists ? "New secret" : "Make hook"}</Button>
          </div>
          {exists && <p className="text-xs text-muted-foreground">A hook for {app} ({env}) exists. A new secret replaces it: the repository&apos;s secret must be updated, or releases stop being recorded.</p>}
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Close</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
