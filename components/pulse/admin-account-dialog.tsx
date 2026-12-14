"use client"

/** Record an admin account in an outside service (API mode): who holds it and whether two-step sign-in is on. */
import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { Field } from "@/components/kit/detail"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { defenceExtras } from "@/lib/api/pulse/defence"
import { errorMessage } from "@/lib/api-error"

export function AdminAccountDialog({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient()
  const [system, setSystem] = useState("")
  const [account, setAccount] = useState("")
  const [mfa, setMfa] = useState<"on" | "off" | "unknown">("unknown")
  const go = useMutation({
    mutationFn: () => defenceExtras.addAdminAccount(system.trim(), account.trim(), [], mfa),
    onSuccess: () => { toast.success("Account recorded"); void qc.invalidateQueries({ queryKey: ["access"] }); onClose() },
    onError: (e) => toast.error(errorMessage(e)),
  })
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Record an admin account</DialogTitle><DialogDescription>An account that can change things in an outside service YPF depends on (GitHub, the domain registrar, the cloud). Never type a password here.</DialogDescription></DialogHeader>
        <div className="space-y-3">
          <Field label="Service" htmlFor="aa-s"><Input id="aa-s" value={system} onChange={(e) => setSystem(e.target.value)} placeholder="e.g. GitHub organisation" maxLength={80} autoFocus /></Field>
          <Field label="Account" htmlFor="aa-a" hint="The name or email of the account, not its password."><Input id="aa-a" value={account} onChange={(e) => setAccount(e.target.value)} placeholder="e.g. ypf-africa (owners)" maxLength={80} /></Field>
          <Field label="Two-step sign-in" htmlFor="aa-m"><Select value={mfa} onValueChange={(v) => setMfa(v as typeof mfa)}><SelectTrigger id="aa-m" className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="unknown">Not checked yet</SelectItem><SelectItem value="on">On</SelectItem><SelectItem value="off">Off</SelectItem></SelectContent></Select></Field>
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={go.isPending || system.trim().length < 2 || account.trim().length < 2} onClick={() => go.mutate()}>Record</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
