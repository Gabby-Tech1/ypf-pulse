"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { CheckCheck } from "lucide-react"
import { EmptyState, ErrorState, LoadingRows, PageHeader } from "@/components/common"
import { NotificationItem, useNotifications } from "@/components/shell/notifications-bell"
import { Button } from "@/components/ui/button"
import { pulse } from "@/lib/data"

export default function NotificationsPage() {
  const qc = useQueryClient()
  const q = useNotifications()
  const read = useMutation({ mutationFn: (ids?: string[]) => pulse.markNotificationsRead(ids), onSuccess: () => void qc.invalidateQueries({ queryKey: ["notifications"] }) })
  return (
    <>
      <PageHeader title="Updates" description="What happened to things you look after: findings assigned to you, blocks lifted, rules changed, devices signed out." actions={!!q.data?.some((n) => !n.read) && <Button variant="outline" onClick={() => read.mutate(undefined)}><CheckCheck /> Mark all read</Button>} />
      {q.error ? <ErrorState error={q.error} /> : !q.data ? <LoadingRows /> : !q.data.length ? <EmptyState title="No updates yet" /> : (
        <div className="surface divide-y overflow-hidden">{q.data.map((n) => <NotificationItem key={n.id} n={n} onOpen={() => read.mutate([n.id])} />)}</div>
      )}
    </>
  )
}
