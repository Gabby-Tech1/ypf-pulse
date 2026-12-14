"use client"

/** Jobs & backups dialogs (API mode): add a check-in job, rotate its secret, see its example, and set the backup alert time. */
import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { Field } from "@/components/kit/detail"
import { CopyBlock, SecretDialog } from "@/components/pulse/secret-reveal"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { API_URL } from "@/lib/api/http"
import { errorMessage } from "@/lib/api-error"
import { type BackupRhythm, type RunAdmin } from "@/lib/api/pulse/runAdmin"
import { ageText, checkinCurl, everyMinutes } from "@/lib/pulse/snippets"

const EVERY = [["hourly", "Every hour", "hour"], ["daily", "Every day", "day"], ["weekly", "Every week", "week"], ["monthly", "Every month", "month"]] as const

export function CheckinDialog({ admin, onClose }: { admin: RunAdmin; onClose: () => void }) {
  const qc = useQueryClient()
  const [name, setName] = useState("")
  const [every, setEvery] = useState<(typeof EVERY)[number][0]>("daily")
  const [grace, setGrace] = useState("60")
  const [made, setMade] = useState<{ key: string; secret: string } | null>(null)
  const go = useMutation({
    mutationFn: () => admin.createCheckin({ name: name.trim(), schedule: EVERY.find((e) => e[0] === every)![1], everyMin: everyMinutes(every), graceMin: Number(grace) || 0 }),
    onSuccess: (r) => { void qc.invalidateQueries({ queryKey: ["jobs"] }); setMade(r) },
    onError: (e) => toast.error(errorMessage(e)),
  })
  if (made) return <SecretDialog title="Job added" description={`${name} must now check in every ${EVERY.find((e) => e[0] === every)![2]}. Put this secret and the example below in the script that runs it.`} secret={made.secret} secretLabel="Check-in secret (PULSE_CHECKIN_SECRET)" extras={[{ label: "Add this as the last line of the job", value: checkinCurl(API_URL, made.key) }]} onClose={onClose} />
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Add a check-in job</DialogTitle><DialogDescription>For a job that runs outside YPF&apos;s servers (a cron on a machine, a GitHub Action). It tells Pulse when it finishes; if it doesn&apos;t by its deadline, you are alerted.</DialogDescription></DialogHeader>
        <div className="space-y-3">
          <Field label="Name" htmlFor="ck-n"><Input id="ck-n" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Nightly member export" maxLength={80} autoFocus /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Runs" htmlFor="ck-e"><Select value={every} onValueChange={(v) => setEvery(v as typeof every)}><SelectTrigger id="ck-e" className="w-full"><SelectValue /></SelectTrigger><SelectContent>{EVERY.map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent></Select></Field>
            <Field label="Late after (minutes)" htmlFor="ck-g" hint="Extra time before Pulse alerts."><Input id="ck-g" inputMode="numeric" value={grace} onChange={(e) => setGrace(e.target.value.replace(/\D/g, ""))} /></Field>
          </div>
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={go.isPending || name.trim().length < 3} onClick={() => go.mutate()}>Add job</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** The rotate confirmation and the new secret (the old one stops working at once). */
export function RotateDialog({ admin, job, onClose }: { admin: RunAdmin; job: { key: string; name: string }; onClose: () => void }) {
  const [secret, setSecret] = useState<string | null>(null)
  const go = useMutation({ mutationFn: () => admin.rotateCheckin(job.key), onSuccess: (r) => setSecret(r.secret), onError: (e) => toast.error(errorMessage(e)) })
  if (secret) return <SecretDialog title="New secret" description={`The old secret for ${job.name} no longer works. Update the script that runs it.`} secret={secret} secretLabel="Check-in secret (PULSE_CHECKIN_SECRET)" extras={[{ label: "Example", value: checkinCurl(API_URL, job.key) }]} onClose={onClose} />
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Make a new secret for {job.name}?</DialogTitle><DialogDescription>The current secret stops working immediately, so the job will look late until its script is updated with the new one.</DialogDescription></DialogHeader>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={go.isPending} onClick={() => go.mutate()}>Make a new secret</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** The example call for a check-in job (the secret itself can't be shown again). */
export function ExampleDialog({ job, onClose }: { job: { key: string; name: string }; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader><DialogTitle>How {job.name} checks in</DialogTitle><DialogDescription>Run this when the job finishes. The secret is the one shown when the job was added; if it is lost, make a new one.</DialogDescription></DialogHeader>
        <CopyBlock label="Example" value={checkinCurl(API_URL, job.key)} />
        <p className="text-xs text-muted-foreground">To say it ran but failed, send <span className="font-mono">{`{"ok": false}`}</span>. Pulse alerts straight away.</p>
        <DialogFooter><Button onClick={onClose}>Close</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** How old a backup may get before Pulse alerts: worked out from the real schedule, or set by hand. */
export function BackupThresholdDialog({ admin, rhythm, onClose }: { admin: RunAdmin; rhythm: BackupRhythm; onClose: () => void }) {
  const qc = useQueryClient()
  const [hours, setHours] = useState(rhythm.overridden ? String(Math.round(rhythm.maxAgeMin / 60)) : "")
  const go = useMutation({
    mutationFn: (h: number | null) => admin.setBackupThreshold(h),
    onSuccess: () => { toast.success("Backup alert time saved"); void qc.invalidateQueries({ queryKey: ["jobs"] }); void qc.invalidateQueries({ queryKey: ["overview"] }); onClose() },
    onError: (e) => toast.error(errorMessage(e)),
  })
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>When should Pulse alert about a backup?</DialogTitle><DialogDescription>Backups run {rhythm.schedule.toLowerCase()}. By default Pulse allows twice that gap plus two hours, which is {ageText(rhythm.derivedMaxAgeMin)}. You can set your own limit.</DialogDescription></DialogHeader>
        <Field label="Alert when the latest backup is older than (hours)" htmlFor="bt-h" hint={rhythm.overridden ? `Set by hand. Leave empty to go back to ${ageText(rhythm.derivedMaxAgeMin)}.` : "Leave empty to use the schedule."}><Input id="bt-h" inputMode="numeric" value={hours} onChange={(e) => setHours(e.target.value.replace(/\D/g, ""))} placeholder={String(Math.round(rhythm.derivedMaxAgeMin / 60))} /></Field>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={go.isPending || (hours !== "" && Number(hours) < 1)} onClick={() => go.mutate(hours === "" ? null : Number(hours))}>Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
