/**
 * YPF Pulse's navigation. Other YPF apps (Finance, People, Studio, UMS) are separate apps
 * listed in `suite.ts`; this file is only this app's menu and quick actions.
 */
import {
  Activity, Bell, BookOpen, BookMarked, FlaskConical, Mail, Plug, Search as SearchIcon, ListTodo, Clock4, CreditCard, FileWarning, Gauge, Home, KeyRound, Laptop, Megaphone, PhoneCall, Plus, Rocket, Settings, ShieldBan, ShieldAlert, Siren, Server, Wrench, type LucideIcon,
} from "lucide-react"
import { isTechnical, P, type Permission } from "@/lib/permissions"
import type { Role } from "@/lib/types"

/** Whether someone may see an item: no rule, or they hold the permission (any of a list). */
export const allowed = (need: Permission | Permission[] | undefined, can: (p: Permission) => boolean) => !need || (Array.isArray(need) ? need.some(can) : can(need))

/**
 * Where people outside the technical team may go: the summary and their
 * updates. Board members who are also staff here (pulse.board_viewer) can
 * clock in; UMS-only board members and the super admin aren't staff.
 */
export const boardPaths = (roles: readonly Role[]) => ["/summary", "/notifications", ...(roles.includes("pulse.board_viewer") ? ["/clock"] : [])]
const under = (path: string, base: string) => (base === "/" ? path === "/" : path === base || path.startsWith(`${base}/`))
/**
 * The UMS super admin isn't on the technical team but reads everything here,
 * view only: every page guarded by a read right they hold (given `can`).
 * The backend refuses any change.
 */
const superAdminReads = (path: string, can: (p: Permission) => boolean) =>
  PULSE.sections.some((s) => s.items.some((i) => i.need && allowed(i.need, can) && under(path, i.href)))
export const boardAllows = (href: string, roles: readonly Role[], can?: (p: Permission) => boolean) => {
  if (isTechnical(roles)) return true
  const path = href.split("?")[0].split("#")[0]
  if (boardPaths(roles).some((p) => under(path, p))) return true
  return !!can && roles.includes("core.oversight_admin") && superAdminReads(path, can)
}
/** The menu rule everywhere (sidebar, search, quick actions). */
export const visible = (item: { href: string; need?: Permission | Permission[] }, can: (p: Permission) => boolean, roles: readonly Role[]) =>
  allowed(item.need, can) && boardAllows(item.href, roles, can)

export interface NavItem {
  href: string
  label: string
  icon: LucideIcon
  description?: string
  need?: Permission | Permission[]
  badge?: "tasks"
  keywords?: string[]
}
export interface NavSection {
  label?: string
  items: NavItem[]
  footer?: boolean
}
export interface QuickAction {
  id: string
  label: string
  description: string
  href: string
  icon: LucideIcon
  need?: Permission | Permission[]
  keywords?: string[]
}
export interface AppModule {
  id: string
  name: string
  tagline: string
  icon: LucideIcon
  basePath: string
  status: "live" | "soon"
  sections: NavSection[]
  actions: QuickAction[]
}

export const PULSE: AppModule = {
  id: "pulse",
  name: "Pulse",
  tagline: "Keep YPF running and safe",
  icon: Activity,
  basePath: "/",
  status: "live",
  sections: [
    {
      items: [
        { href: "/", label: "Overview", icon: Home, need: P.HEALTH_READ, description: "Is everything up, safe and paid for?" },
        { href: "/clock", label: "Clock in", icon: Clock4, description: "Clock in and out with a selfie and your location; your hours go to HR", keywords: ["attendance", "clock", "check in", "hours", "timesheet", "work"] },
        { href: "/todo", label: "To do", icon: ListTodo, description: "Everything waiting for you, from every part of Pulse", keywords: ["tasks", "inbox", "waiting"] },
        { href: "/alerts", label: "Alerts", icon: Siren, need: P.HEALTH_READ, badge: "tasks", description: "Outages, low credits, missed jobs and attacks, newest first", keywords: ["incidents", "on call", "page", "notifications"] },
      ],
    },
    {
      label: "Health",
      items: [
        { href: "/services", label: "Status board", icon: Server, need: P.HEALTH_READ, description: "Every app and service: up, slow or down", keywords: ["uptime", "down", "latency", "health", "maintenance"] },
        { href: "/credits", label: "Credits & renewals", icon: CreditCard, need: P.HEALTH_READ, description: "SMS, email, Paystack, AI spend, storage; what expires when", keywords: ["sms", "balance", "quota", "email", "paystack", "certificate", "domain", "token", "expiry"] },
        { href: "/jobs", label: "Jobs & backups", icon: Clock4, need: P.HEALTH_READ, description: "Scheduled jobs, queues, backups and integrity checks", keywords: ["cron", "heartbeat", "backup", "restore", "queue", "pg-boss"] },
        { href: "/releases", label: "Releases & errors", icon: Rocket, need: P.HEALTH_READ, description: "What was released, and errors and speed around it", keywords: ["deploy", "sentry", "errors", "slow", "rollback"] },
        { href: "/status", label: "Status page", icon: Megaphone, need: P.HEALTH_READ, description: "What staff see when something is wrong", keywords: ["status", "announce", "outage"] },
      ],
    },
    {
      label: "Respond",
      items: [
        { href: "/incidents", label: "Incidents", icon: Siren, need: P.HEALTH_READ, description: "Run a serious problem from detection to review", keywords: ["incident", "outage", "breach", "commander", "review", "game day"] },
        { href: "/playbooks", label: "Playbooks", icon: BookMarked, need: P.HEALTH_READ, description: "Step-by-step guides for the problems we expect", keywords: ["runbook", "checklist", "account takeover", "ransomware", "leaked secret"] },
        { href: "/posture", label: "Posture", icon: Gauge, need: P.HEALTH_READ, description: "How safe and reliable YPF is, with where each figure came from", keywords: ["score", "sla", "mttr", "uptime", "mfa", "backups", "certificates"] },
        { href: "/disclosures", label: "Reports from outside", icon: Mail, need: P.FINDINGS_ALL, description: "Weaknesses reported through the public form", keywords: ["disclosure", "security.txt", "bug bounty", "researcher"] },
      ],
    },
    {
      label: "Security",
      items: [
        { href: "/findings", label: "Findings", icon: FileWarning, need: P.FINDINGS_READ, description: "Weaknesses in code, servers, websites and email, with owners and deadlines", keywords: ["vulnerability", "cve", "secret", "dependency", "scan"] },
        { href: "/blocks", label: "Blocks", icon: ShieldBan, need: P.ALERTS_READ, description: "What's blocked right now, and bigger actions", keywords: ["ip", "throttle", "kill switch", "attack", "revoke"] },
        { href: "/assets", label: "Assets", icon: ShieldAlert, need: P.HEALTH_READ, description: "What we watch and scan, with owners", keywords: ["repo", "domain", "inventory"] },
        { href: "/devices", label: "Devices", icon: Laptop, need: P.DEVICES, description: "Laptops and phones used for YPF work", keywords: ["phone", "laptop", "lost", "mdm"] },
      ],
    },
    {
      label: "Team",
      items: [
        { href: "/oncall", label: "On-call & runbooks", icon: PhoneCall, need: P.HEALTH_READ, description: "Who's on call, and what to do when", keywords: ["rota", "runbook", "playbook", "escalation"] },
        { href: "/access", label: "Access", icon: KeyRound, need: P.ACCESS, description: "Admin accounts, MFA and leavers", keywords: ["admin", "mfa", "leaver", "offboarding"] },
        { href: "/integrations", label: "Integrations", icon: Plug, need: P.HEALTH_READ, description: "What Pulse is connected to, and how to connect the rest", keywords: ["connectors", "sentry", "github", "setup", "ai"] },
        { href: "/summary", label: "Board summary", icon: Gauge, need: P.SUMMARY_READ, description: "One page a month for the board", keywords: ["report", "board", "risk"] },
      ],
    },
    {
      label: "Account",
      footer: true,
      items: [
        { href: "/notifications", label: "Updates", icon: Bell, description: "What happened to things you look after" },
        { href: "/settings", label: "Settings", icon: Settings, need: P.HEALTH_READ, description: "Rules, auto-block policy, deadlines, allowlist, audit", keywords: ["policy", "rules", "kill switch", "allowlist", "sla", "audit"] },
      ],
    },
  ],
  actions: [
    { id: "incident", label: "Open an incident", description: "A serious problem that needs one person in charge", href: "/incidents?new=1", icon: Siren, need: P.INCIDENTS, keywords: ["outage", "attack", "breach"] },
    { id: "gameday", label: "Start a game day", description: "Practise a playbook; nothing is real", href: "/incidents", icon: FlaskConical, need: P.INCIDENTS, keywords: ["drill", "practice", "tabletop"] },
    { id: "search", label: "Search everything", description: "Alerts, findings, incidents, services, assets", href: "/search", icon: SearchIcon, need: P.HEALTH_READ },
    { id: "status", label: "Post a status update", description: "Tell staff what's wrong and that you're on it", href: "/status?new=1", icon: Megaphone, need: P.STATUS_POST },
    { id: "maint", label: "Plan maintenance", description: "Silence alerts and show a banner", href: "/services?maintenance=1", icon: Wrench, need: P.HEALTH_MANAGE },
    { id: "block", label: "Block an address", description: "Stop an attacking IP for a few hours", href: "/blocks?new=1", icon: ShieldBan, need: P.BLOCKS_LIFT },
    { id: "finding", label: "Add a finding", description: "From a pen test, audit or report", href: "/findings?new=1", icon: Plus, need: P.ASSETS },
    { id: "topup", label: "Record a top-up", description: "SMS or other credit was added", href: "/credits", icon: CreditCard, need: P.HEALTH_READ },
    { id: "runbooks", label: "Open runbooks", description: "What to do when something breaks", href: "/oncall#runbooks", icon: BookOpen, need: P.HEALTH_READ },
  ],
}

export const MODULES: AppModule[] = [PULSE]

export const moduleFor = (pathname: string): AppModule => { void pathname; return PULSE }

/** The nav item a path belongs to, with its section, for breadcrumbs and titles. */
export function locate(pathname: string): { module: AppModule; section?: NavSection; item?: NavItem } {
  let best: { section: NavSection; item: NavItem } | undefined
  for (const section of PULSE.sections) {
    for (const item of section.items) {
      const hit = item.href === "/" ? pathname === "/" : pathname === item.href || pathname.startsWith(`${item.href}/`)
      if (hit && (!best || item.href.length > best.item.href.length)) best = { section, item }
    }
  }
  return { module: PULSE, ...best }
}

export const FINANCE = PULSE
export const PEOPLE = PULSE
