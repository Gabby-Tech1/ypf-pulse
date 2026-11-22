"use client"

/** The bell: what's waiting for you, plus what happened to your things (approved, sent back, paid…). */
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Bell, CheckCheck, Inbox } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { pulse } from "@/lib/data"
import { formatDateTime } from "@/lib/money"
import type { AppNotification } from "@/lib/types"
import { cn } from "@/lib/utils"

const DOT: Record<NonNullable<AppNotification["tone"]>, string> = { good: "bg-emerald-500", warn: "bg-amber-500", bad: "bg-red-500", info: "bg-sky-500" }

export function useNotifications() {
  return useQuery({ queryKey: ["notifications"], queryFn: () => pulse.notifications(), refetchInterval: 30_000 })
}

export function NotificationItem({ n, onOpen }: { n: AppNotification; onOpen?: () => void }) {
  const router = useRouter()
  return (
    <button
      onClick={() => { onOpen?.(); if (n.href) router.push(n.href) }}
      className={cn("flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/60", !n.read && "bg-accent/40")}
    >
      <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read ? "bg-transparent" : DOT[n.tone ?? "info"])} />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{n.title}</span>
        {n.body && <span className="mt-0.5 block text-xs text-muted-foreground">{n.body}</span>}
        <span className="mt-1 block text-[11px] text-muted-foreground">{formatDateTime(n.at)}</span>
      </span>
    </button>
  )
}

export function NotificationsBell() {
  const qc = useQueryClient()
  const tasks = useQuery({ queryKey: ["tasks"], queryFn: () => pulse.tasks() })
  const q = useNotifications()
  const unread = (q.data ?? []).filter((n) => !n.read).length
  const waiting = tasks.data?.length ?? 0
  const read = useMutation({ mutationFn: (ids?: string[]) => pulse.markNotificationsRead(ids), onSuccess: () => void qc.invalidateQueries({ queryKey: ["notifications"] }) })
  const count = waiting + unread
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={`Notifications: ${waiting} waiting for you, ${unread} unread`}>
          <Bell />
          {count > 0 && <span className="absolute top-1.5 right-1.5 flex min-w-4 items-center justify-center rounded-full bg-attention px-1 text-[10px] font-bold text-white">{count > 99 ? "99+" : count}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className="w-[min(380px,92vw)] overflow-hidden rounded-xl p-0">
        <Link href="/todo" className="flex items-center justify-between gap-2 border-b bg-muted/40 px-4 py-3 text-sm hover:bg-muted">
          <span className="flex items-center gap-2 font-medium"><Inbox className="size-4" /> {waiting ? `${waiting} waiting for your decision` : "Nothing waiting for you"}</span>
          <span className="text-xs text-primary">To do →</span>
        </Link>
        <div className="flex items-center justify-between px-4 pt-3 pb-1">
          <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Updates</span>
          {unread > 0 && <button className="flex items-center gap-1 text-xs text-primary hover:underline" onClick={() => read.mutate(undefined)}><CheckCheck className="size-3.5" /> Mark all read</button>}
        </div>
        <div className="max-h-[360px] divide-y overflow-y-auto">
          {(q.data ?? []).slice(0, 8).map((n) => <NotificationItem key={n.id} n={n} onOpen={() => read.mutate([n.id])} />)}
          {q.data && !q.data.length && <p className="px-4 py-6 text-center text-sm text-muted-foreground">No updates yet. You&apos;ll hear here when something you look after needs you.</p>}
        </div>
        <Link href="/notifications" className="block border-t px-4 py-2.5 text-center text-xs font-medium text-primary hover:bg-muted">See all updates</Link>
      </PopoverContent>
    </Popover>
  )
}
