"use client"

/**
 * The platform shell: module switcher, navigation (from the module
 * registry), breadcrumbs, search (⌘K), a "New" menu of quick actions, the
 * approvals bell, and the payouts-freeze banner.
 */
import { NotificationsBell } from "@/components/shell/notifications-bell"
import { useEffect, useState, type ReactNode } from "react"
import Image from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useQuery } from "@tanstack/react-query"
import { useTheme } from "next-themes"
import { ArrowUpRight, Check, ChevronDown, ChevronRight, ChevronsUpDown, CircleHelp, LogOut, Settings, Menu, Moon, OctagonAlert, PanelLeftClose, PanelLeftOpen, RotateCcw, Search, Sun, X } from "lucide-react"
import { FloatingDock } from "@/components/floating-dock"
import { ProfileMenu } from "@/components/shell/profile-menu"
import { CommandMenu, useCommandMenu } from "@/components/shell/command-menu"
import { Shortcuts } from "@/components/shell/shortcuts"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { DATA_SOURCE, pulse, resetMockData } from "@/lib/data"
import { nameOf } from "@/lib/mock/seed"
import { formatDateTime } from "@/lib/money"
import { ROLE_LABELS } from "@/lib/permissions"
import { FINANCE, locate, moduleFor, visible } from "@/lib/platform/modules"
import { useSession } from "@/lib/session"
import { SUITE, suiteUrl } from "@/lib/platform/suite"

const APP_ID = "pulse"
import { cn } from "@/lib/utils"

const initials = (name: string) => name.split(" ").map((p) => p[0]).slice(0, 2).join("")

function useCollapsed(): [boolean, (v: boolean) => void] {
  const [collapsed, setCollapsed] = useState(false)
  useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem("ypf.sidebar") === "collapsed")
    } catch {
      /* ignore */
    }
  }, [])
  return [
    collapsed,
    (v) => {
      setCollapsed(v)
      try {
        window.localStorage.setItem("ypf.sidebar", v ? "collapsed" : "open")
      } catch {
        /* ignore */
      }
    },
  ]
}

/** The role prefixes that give someone access to each YPF app. Each team works only in its own app; UMS oversight roles (core.*) belong to the UMS. */
const APP_ROLE: Record<string, string[]> = { ums: ["ums.", "core."], finance: ["finance."], people: ["hr."], studio: ["studio."], pulse: ["pulse."] }

function ModuleSwitcher({ collapsed }: { collapsed: boolean }) {
  const pathname = usePathname()
  const current = moduleFor(pathname)
  const { me } = useSession()
  // Live: the backend says which apps this person can open. Demo: guess from the roles.
  const opens = (id: string) => (me?.apps ? me.apps.includes(id) : (me?.roles ?? []).some((r) => (APP_ROLE[id] ?? [`${id}.`]).some((p) => r.startsWith(p))))
  const mine = SUITE.filter((a) => a.id === APP_ID || (a.status === "live" && opens(a.id)))
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className={cn("flex w-full items-center gap-3 rounded-lg p-1.5 text-left transition-colors hover:bg-sidebar-accent/70", collapsed && "justify-center")}>
          <Image src="/logo.png" alt="YPF Africa" width={32} height={32} className="size-8 rounded-lg bg-white p-0.5 ring-1 ring-border" />
          {!collapsed && (
            <>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate text-sm font-semibold text-foreground">YPF {current.name}</span>
                <span className="block truncate text-xs text-muted-foreground">YPF Ghana · GHS</span>
              </span>
              <ChevronsUpDown className="size-4 text-muted-foreground" />
            </>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72">
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">{mine.length > 1 ? "Your YPF apps · one login" : "Your YPF app"}</DropdownMenuLabel>
        {mine.map((a) => {
          const here = a.id === APP_ID
          const live = here || a.status === "live"
          const body = (
            <>
              <span className={cn("mt-0.5 flex size-8 items-center justify-center rounded-md", live ? "bg-accent text-accent-foreground" : "bg-muted")}><a.icon className="size-4" /></span>
              <span className="flex-1"><span className="block font-medium">{a.name}</span><span className="block text-xs text-muted-foreground">{a.tagline}</span></span>
              {here ? <Check className="mt-1 size-4 text-primary" /> : !live ? <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide">Soon</span> : <ArrowUpRight className="mt-1 size-3.5 text-muted-foreground" />}
            </>
          )
          return (
            <DropdownMenuItem key={a.id} disabled={!live} asChild={live} className="items-start gap-3 py-2">
              {!live ? <span className="flex w-full items-start gap-3">{body}</span> : here ? <Link href="/">{body}</Link> : <a href={suiteUrl(a)}>{body}</a>}
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Which labelled menu groups are open. All start folded (a short menu), except the one you're in. */
function useOpenSections(): [Set<string>, (label: string) => void] {
  const [open, setOpen] = useState<Set<string>>(new Set())
  useEffect(() => {
    try {
      setOpen(new Set(JSON.parse(window.localStorage.getItem("ypf.nav.open.v2") ?? "[]") as string[]))
    } catch {
      /* ignore */
    }
  }, [])
  const toggle = (label: string) =>
    setOpen((c) => {
      const n = new Set(c)
      if (n.has(label)) n.delete(label)
      else n.add(label)
      try {
        window.localStorage.setItem("ypf.nav.open.v2", JSON.stringify([...n]))
      } catch {
        /* ignore */
      }
      return n
    })
  return [open, toggle]
}

function SidebarNav({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const pathname = usePathname()
  const { can, me } = useSession()
  const tasks = useQuery({ queryKey: ["tasks"], queryFn: () => pulse.tasks() })
  const { module, item: activeItem, section: activeSection } = locate(pathname)
  const [opened, toggle] = useOpenSections()
  return (
    <nav aria-label="Main" className="flex-1 space-y-4 overflow-y-auto px-3 py-2 no-scrollbar">
      {module.sections.map((section, si) => {
        if (section.footer) return null
        const items = section.items.filter((i) => visible(i, can, me?.roles ?? []))
        if (!items.length) return null
        // The section you're in always stays open.
        const isOpen = collapsed || !section.label || opened.has(section.label) || activeSection === section
        const waiting = items.some((i) => i.badge === "tasks") && (tasks.data?.length ?? 0) > 0
        return (
          <div key={si} className="space-y-0.5">
            {section.label && !collapsed && (
              <button
                onClick={() => toggle(section.label!)}
                aria-expanded={isOpen}
                className="group flex w-full items-center justify-between rounded-md px-2.5 pb-1 text-[11px] font-medium tracking-wider text-muted-foreground/80 uppercase transition-colors hover:text-foreground"
              >
                <span className="flex items-center gap-1.5">{section.label}{!isOpen && waiting && <span className="size-1.5 rounded-full bg-attention" />}</span>
                <ChevronDown className={cn("size-3.5 opacity-0 transition-all group-hover:opacity-100", !isOpen && "-rotate-90 opacity-60")} />
              </button>
            )}
            {section.label && collapsed && si > 0 && <div className="mx-3 mb-2 border-t" />}
            <div className={cn("grid transition-[grid-template-rows] duration-200 ease-out", isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}>
              <div className="space-y-0.5 overflow-hidden">
                {items.map((item) => {
                  const active = activeItem?.href === item.href
                  const count = item.badge === "tasks" ? (tasks.data?.length ?? 0) : 0
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={onNavigate}
                      tabIndex={isOpen ? undefined : -1}
                      title={collapsed ? item.label : undefined}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] transition-colors",
                        collapsed && "justify-center px-0",
                        active ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground" : "text-sidebar-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
                      )}
                    >
                      <item.icon className={cn("size-[18px] shrink-0", active ? "text-primary" : "text-muted-foreground group-hover:text-foreground")} />
                      {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
                      {count > 0 && (collapsed ? (
                        <span className="absolute top-1 right-2 size-2 rounded-full bg-attention" />
                      ) : (
                        <span className="tabular rounded-full bg-attention/15 px-1.5 py-0.5 text-[11px] font-semibold text-[color:var(--attention)]">{count}</span>
                      ))}
                    </Link>
                  )
                })}
              </div>
            </div>
          </div>
        )
      })}
    </nav>
  )
}

/** Profile and collapse only. Help, Settings and Updates live in the profile menu and the header. */
function SidebarFooter({ collapsed, onToggle }: { collapsed: boolean; onToggle?: () => void; onNavigate?: () => void }) {
  return (
    <div className="space-y-1 border-t p-3">
      {DATA_SOURCE === "mock" && !collapsed && <p className="mx-1 my-2 rounded-lg bg-accent/60 px-3 py-1.5 text-[11px] text-accent-foreground">Demo mode · sample data</p>}
      <div className={cn("flex items-center gap-1 pt-1", collapsed && "flex-col")}>
        <div className="min-w-0 flex-1"><ProfileMenu collapsed={collapsed} /></div>
        {onToggle && (
          <Button variant="ghost" size="icon-sm" className="shrink-0 text-muted-foreground" onClick={onToggle} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} title={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
            {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
          </Button>
        )}
      </div>
    </div>
  )
}

function Breadcrumbs() {
  const pathname = usePathname()
  const { module, section, item } = locate(pathname)
  const deeper = item && pathname !== item.href && !(item.href === "/" && pathname === "/")
  return (
    <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1.5 text-sm md:flex">
      <span className="text-muted-foreground">{module.name}</span>
      {section?.label && section.label !== item?.label && (<><ChevronRight className="size-3.5 text-muted-foreground/60" /><span className="text-muted-foreground">{section.label}</span></>)}
      {item && item.href !== "/" && (
        <>
          <ChevronRight className="size-3.5 text-muted-foreground/60" />
          {deeper ? <Link href={item.href} className="text-muted-foreground hover:text-foreground">{item.label}</Link> : <span className="font-medium">{item.label}</span>}
        </>
      )}
      {deeper && (<><ChevronRight className="size-3.5 text-muted-foreground/60" /><span className="font-medium">Details</span></>)}
    </nav>
  )
}


export function AppShell({ children }: { children: ReactNode }) {
  const { me, signOut } = useSession()
  const { resolvedTheme, setTheme } = useTheme()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [collapsed, setCollapsed] = useCollapsed()
  // Any page uses the whole width when the sidebar is collapsed (as in Studio).
  const cmd = useCommandMenu()
  const tasks = useQuery({ queryKey: ["tasks"], queryFn: () => pulse.tasks() })

  return (
    <div className={cn("min-h-dvh lg:grid", collapsed ? "lg:grid-cols-[72px_1fr]" : "lg:grid-cols-[256px_1fr]")}>
      <aside className="sticky top-0 hidden h-dvh flex-col border-r bg-sidebar lg:flex">
        <div className="p-3"><ModuleSwitcher collapsed={collapsed} /></div>
        <SidebarNav collapsed={collapsed} />
        <SidebarFooter collapsed={collapsed} onToggle={() => setCollapsed(!collapsed)} />
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button aria-label="Close menu" className="absolute inset-0 bg-black/40 backdrop-blur-[1px]" onClick={() => setMobileOpen(false)} />
          <aside className="relative flex h-full w-72 flex-col bg-sidebar shadow-2xl">
            <div className="flex items-center gap-2 p-3"><div className="flex-1"><ModuleSwitcher collapsed={false} /></div><Button variant="ghost" size="icon" aria-label="Close menu" onClick={() => setMobileOpen(false)}><X /></Button></div>
            <SidebarNav collapsed={false} onNavigate={() => setMobileOpen(false)} />
            <SidebarFooter collapsed={false} onNavigate={() => setMobileOpen(false)} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/85 px-4 backdrop-blur-md sm:px-6">
          <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open menu" onClick={() => setMobileOpen(true)}><Menu /></Button>
          <Breadcrumbs />
          <div className="flex-1" />
          <button onClick={() => cmd.setOpen(true)} className="flex h-9 items-center gap-2 rounded-lg border bg-card px-3 text-sm text-muted-foreground shadow-xs transition-colors hover:border-ring/40 hover:text-foreground sm:w-64">
            <Search className="size-4" />
            <span className="hidden flex-1 text-left sm:inline">Search…</span>
            <kbd className="hidden rounded border bg-muted px-1.5 font-sans text-[11px] sm:inline">⌘K</kbd>
          </button>
          <Button variant="ghost" size="icon" asChild aria-label="Help and guides" title="Help and guides">
            <Link href="/help"><CircleHelp /></Link>
          </Button>
          <NotificationsBell />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="relative rounded-full ring-offset-2 ring-offset-background transition-shadow hover:ring-2 hover:ring-primary/30 focus-visible:ring-2 focus-visible:ring-ring" aria-label="Account">
                <Avatar className="size-8">{me?.photoUrl && <AvatarImage src={me.photoUrl} alt="" />}<AvatarFallback className="bg-gradient-to-br from-[#6a2fa8] to-primary text-xs font-semibold text-white">{initials(me?.fullName ?? "?")}</AvatarFallback></Avatar>
                <span className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full bg-emerald-500 ring-2 ring-background" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" sideOffset={8} className="w-60 rounded-xl p-1.5">
              <DropdownMenuLabel className="flex items-center gap-3 px-2 py-2">
                <Avatar className="size-9">{me?.photoUrl && <AvatarImage src={me.photoUrl} alt="" />}<AvatarFallback className="bg-gradient-to-br from-[#6a2fa8] to-primary text-xs font-semibold text-white">{initials(me?.fullName ?? "?")}</AvatarFallback></Avatar>
                <span className="min-w-0">
                  <span className="block truncate font-medium">{me?.fullName}</span>
                  <span className="block truncate text-xs font-normal text-muted-foreground">{me?.roles[0] ? ROLE_LABELS[me.roles[0]] : me?.title}</span>
                </span>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild><Link href="/settings"><Settings /> Settings</Link></DropdownMenuItem>
              <DropdownMenuItem asChild><Link href="/help"><CircleHelp /> Help &amp; guides</Link></DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => void signOut()} className="text-destructive focus:bg-destructive/10 focus:text-destructive [&_svg]:!text-destructive"><LogOut /> Sign out</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>
        <main data-app-main className={cn("mx-auto w-full flex-1 space-y-6 px-4 pt-6 pb-28 transition-[max-width] duration-300 sm:px-6 lg:pt-8", collapsed ? "max-w-none lg:px-6" : "max-w-[1600px] lg:px-8")}>{children}</main>
      </div>
      <CommandMenu open={cmd.open} onOpenChange={cmd.setOpen} />
      <Shortcuts />
      <FloatingDock />
    </div>
  )
}
