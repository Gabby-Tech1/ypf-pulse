"use client"

/**
 * The person's card at the bottom of the sidebar. Opens upward with:
 * a premium icon theme switcher, PIN status, quick links, keyboard
 * shortcuts, and sign out.
 */
import { useEffect, useState } from "react"
import Link from "next/link"
import { useQuery } from "@tanstack/react-query"
import { useTheme } from "next-themes"
import { Bell, ChevronsUpDown, CircleHelp, Fingerprint, Keyboard, LogOut, Monitor, Moon, RotateCcw, Settings, Sparkles, Sun, User } from "lucide-react"
import { ToneBadge } from "@/components/common"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { auth, DATA_SOURCE, resetMockData } from "@/lib/data"
import { ROLE_LABELS } from "@/lib/permissions"
import { useSession } from "@/lib/session"
import { cn } from "@/lib/utils"

const initials = (name: string) => name.split(" ").map((p) => p[0]).slice(0, 2).join("")

/** Three icon buttons with a gliding thumb. */
export function ThemeSwitch({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  const opts = [
    { v: "light", icon: Sun, label: "Light" },
    { v: "dark", icon: Moon, label: "Dark" },
    { v: "system", icon: Monitor, label: "Match device" },
  ] as const
  const idx = Math.max(0, opts.findIndex((o) => o.v === (mounted ? theme : "light")))
  return (
    <div role="radiogroup" aria-label="Theme" className={cn("relative grid grid-cols-3 rounded-xl bg-muted p-1 shadow-inner", className)}>
      <span
        aria-hidden
        className="absolute top-1 bottom-1 left-1 w-[calc((100%-0.5rem)/3)] rounded-lg bg-card shadow-md ring-1 ring-black/5 transition-transform duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] dark:ring-white/10"
        style={{ transform: `translateX(${idx * 100}%)` }}
      />
      {opts.map((o, i) => (
        <button
          key={o.v}
          role="radio"
          aria-checked={idx === i}
          aria-label={o.label}
          title={o.label}
          onClick={() => setTheme(o.v)}
          className={cn("relative z-10 flex h-8 items-center justify-center rounded-lg transition-colors", idx === i ? "text-foreground" : "text-muted-foreground hover:text-foreground")}
        >
          <o.icon className={cn("size-4 transition-transform duration-300", idx === i && (o.v === "light" ? "rotate-90 text-amber-500" : o.v === "dark" ? "-rotate-12 text-indigo-400" : "text-primary"))} />
        </button>
      ))}
    </div>
  )
}

const SHORTCUTS: [string, string][] = [
  ["⌘ / Ctrl  K", "Search pages, actions and documents"],
  ["⌘ / Ctrl  J", "Ask GTAI"],
  ["Esc", "Close a drawer or dialog"],
  ["↑ ↓  then  Enter", "Move through search results and open one"],
  ["Enter on a table row", "Open its details"],
  ["0–9 and Backspace", "Type your approval PIN"],
]

export function ProfileMenu({ collapsed }: { collapsed: boolean }) {
  const { me, signOut } = useSession()
  const [open, setOpen] = useState(false)
  const [keys, setKeys] = useState(false)
  const pin = useQuery({ queryKey: ["pin-status"], queryFn: () => auth.pinStatus(), enabled: open })
  if (!me) return null
  const role = me.roles[0] ? ROLE_LABELS[me.roles[0]] : me.title
  const item = "flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-sm transition-colors hover:bg-muted [&_svg]:size-4 [&_svg]:text-muted-foreground"

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button className={cn("group flex w-full items-center gap-3 rounded-xl p-2 text-left transition-colors hover:bg-sidebar-accent/70", collapsed && "justify-center p-1.5", open && "bg-sidebar-accent/70")} aria-label="Your account">
            <span className="relative">
              <span className="flex size-9 items-center justify-center rounded-full bg-gradient-to-br from-[#6a2fa8] to-primary text-xs font-semibold text-white shadow-sm">{initials(me.fullName)}</span>
              <span className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full bg-emerald-500 ring-2 ring-sidebar" />
            </span>
            {!collapsed && (
              <>
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block truncate text-sm font-medium text-foreground">{me.fullName}</span>
                  <span className="block truncate text-xs text-muted-foreground">{role}</span>
                </span>
                <ChevronsUpDown className="size-4 text-muted-foreground" />
              </>
            )}
          </button>
        </PopoverTrigger>
        <PopoverContent side="top" align="start" sideOffset={8} className="w-72 overflow-hidden rounded-2xl p-0 shadow-2xl">
          <div className="relative overflow-hidden bg-gradient-to-br from-[#3b1561] via-[#4C1F78] to-[#6a2fa8] p-4 text-white">
            <div aria-hidden className="absolute -top-10 -right-10 size-32 rounded-full bg-[#FF7F0B]/30 blur-2xl" />
            <div className="relative flex items-center gap-3">
              <span className="flex size-11 items-center justify-center rounded-full bg-white/15 text-sm font-semibold ring-2 ring-white/25">{initials(me.fullName)}</span>
              <div className="min-w-0">
                <p className="truncate font-semibold">{me.fullName}</p>
                <p className="truncate text-xs text-white/70">{me.email}</p>
              </div>
            </div>
            <div className="relative mt-3 flex flex-wrap gap-1">
              {(me.roles.length ? me.roles.map((r) => ROLE_LABELS[r]) : ["Staff"]).map((r) => <span key={r} className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-medium">{r}</span>)}
            </div>
          </div>
          <div className="space-y-3 p-3">
            <div>
              <p className="mb-1.5 px-1 text-[11px] font-medium tracking-wider text-muted-foreground uppercase">Appearance</p>
              <ThemeSwitch />
            </div>
            <div className="space-y-0.5 border-t pt-2">
              <Link href="/settings?tab=profile" onClick={() => setOpen(false)} className={item}><User /> My profile</Link>
              <Link href="/settings?tab=security" onClick={() => setOpen(false)} className={item}>
                <Fingerprint /> <span className="flex-1">Approval PIN</span>
                {pin.data && (pin.data.lockedUntil ? <ToneBadge tone="bad">Locked</ToneBadge> : pin.data.set ? <ToneBadge tone="good">On</ToneBadge> : <ToneBadge tone="warn">Set up</ToneBadge>)}
              </Link>
              <Link href="/settings?tab=notifications" onClick={() => setOpen(false)} className={item}><Bell /> Notifications</Link>
              <Link href="/settings" onClick={() => setOpen(false)} className={item}><Settings /> All settings</Link>
            </div>
            <div className="space-y-0.5 border-t pt-2">
              <Link href="/help" onClick={() => setOpen(false)} className={item}><CircleHelp /> Help &amp; guides</Link>
              <button onClick={() => { setOpen(false); setKeys(true) }} className={item}><Keyboard /> <span className="flex-1 text-left">Keyboard shortcuts</span><kbd className="rounded border bg-muted px-1.5 text-[10px] text-muted-foreground">⌘K</kbd></button>
              <Link href="/help#whats-new" onClick={() => setOpen(false)} className={item}><Sparkles /> What&apos;s new</Link>
              {DATA_SOURCE === "mock" && <button onClick={() => { setOpen(false); resetMockData() }} className={item}><RotateCcw /> Reset demo data</button>}
            </div>
            <div className="border-t pt-2">
              <button onClick={() => void signOut()} className={cn(item, "text-destructive hover:bg-destructive/10 [&_svg]:text-destructive")}><LogOut /> Sign out</button>
            </div>
          </div>
        </PopoverContent>
      </Popover>
      <Dialog open={keys} onOpenChange={setKeys}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Keyboard className="size-5" /> Keyboard shortcuts</DialogTitle>
            <DialogDescription>Get around faster.</DialogDescription>
          </DialogHeader>
          <ul className="divide-y rounded-xl border">
            {SHORTCUTS.map(([k, v]) => (
              <li key={k} className="flex items-center justify-between gap-4 px-4 py-2.5 text-sm"><span className="text-muted-foreground">{v}</span><kbd className="rounded-md border bg-muted px-2 py-0.5 font-sans text-xs whitespace-nowrap">{k}</kbd></li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </>
  )
}
