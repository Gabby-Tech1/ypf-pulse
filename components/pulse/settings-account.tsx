"use client"

/** Settings tabs about you: your profile (read only: it comes from your YPF account) and what you want to be told. */
import { useEffect, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { ErrorState, LoadingRows } from "@/components/common"
import { Section } from "@/components/pulse/bits"
import { Button } from "@/components/ui/button"
import { errorMessage } from "@/lib/api-error"
import { pulse } from "@/lib/data"
import { ROLE_LABELS } from "@/lib/permissions"
import type { NotifyPrefs } from "@/lib/pulse/respond-types"
import { useSession } from "@/lib/session"

export function ProfileTab() {
  const { me } = useSession()
  if (!me) return <LoadingRows rows={3} />
  return (
    <Section title="My profile" description="This comes from your YPF account. To change your name, email or photo, use your account in the UMS.">
      <dl className="space-y-3 p-5 text-sm">
        <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Name</dt><dd>{me.fullName}</dd></div>
        <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Email</dt><dd>{me.email}</dd></div>
        <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Roles in Pulse</dt><dd className="text-right">{me.roles.map((r) => ROLE_LABELS[r] ?? r).join(", ") || "None"}</dd></div>
      </dl>
    </Section>
  )
}

export function NotificationsTab() {
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ["notify-prefs"], queryFn: () => pulse.notifyKinds() })
  const [prefs, setPrefs] = useState<NotifyPrefs>({})
  useEffect(() => { if (q.data) setPrefs(q.data.prefs) }, [q.data])
  const save = useMutation({ mutationFn: () => pulse.setNotifyPrefs(prefs), onSuccess: () => { toast.success("Saved"); void qc.invalidateQueries({ queryKey: ["notifications"] }) }, onError: (e) => toast.error(errorMessage(e)) })
  if (q.error) return <ErrorState error={q.error} />
  if (!q.data) return <LoadingRows rows={4} />
  return (
    <Section title="Notifications" description="Choose what shows in your updates. Something that needs you always stays in your To do list.">
      <ul className="divide-y">{q.data.kinds.map((k) => (
        <li key={k.id} className="flex items-center gap-3 px-5 py-3 text-sm"><span className="min-w-0 flex-1"><span className="block font-medium">{k.label}</span><span className="text-xs text-muted-foreground">{k.hint}</span></span>
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" className="size-4 accent-[color:var(--primary)]" checked={prefs[k.id]?.inApp !== false} onChange={(e) => setPrefs((p) => ({ ...p, [k.id]: { inApp: e.target.checked } }))} aria-label={`Show ${k.label} in my updates`} /> In Pulse</label></li>
      ))}</ul>
      <div className="flex items-center justify-between gap-3 border-t p-4"><p className="text-xs text-muted-foreground">Email isn&apos;t available yet, so updates show in Pulse only.</p><Button disabled={save.isPending} onClick={() => save.mutate()}>Save</Button></div>
    </Section>
  )
}
