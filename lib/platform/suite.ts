/**
 * The YPF suite: separate apps on one shared backend and one login.
 * Every app shows this list in its switcher so people can move between the
 * apps they have access to. Keep this file identical in every app.
 */
import { Activity, Building2, Clapperboard, Landmark, Users, type LucideIcon } from "lucide-react"

export type SuiteAppId = "ums" | "finance" | "people" | "studio" | "pulse"
export interface SuiteApp {
  id: SuiteAppId
  name: string
  tagline: string
  icon: LucideIcon
  status: "live" | "soon"
  /** Production address; in development the local port is used instead. */
  url: string
  devPort: number
  env: string | undefined
}

export const SUITE: SuiteApp[] = [
  { id: "ums", name: "UMS", tagline: "Members, chapters, programmes and admin", icon: Building2, status: "live", url: "https://ums.ypfafrica.org", devPort: 3011, env: process.env.NEXT_PUBLIC_UMS_URL },
  { id: "finance", name: "Finance", tagline: "Budgets, spending, payments and the books", icon: Landmark, status: "live", url: "https://finance.ypfafrica.org", devPort: 3100, env: process.env.NEXT_PUBLIC_FINANCE_URL },
  { id: "people", name: "People", tagline: "Hiring, staff records, leave and payroll", icon: Users, status: "live", url: "https://people.ypfafrica.org", devPort: 3200, env: process.env.NEXT_PUBLIC_PEOPLE_URL },
  { id: "studio", name: "Studio", tagline: "AI help for photos, video and design", icon: Clapperboard, status: "live", url: "https://studio.ypfafrica.org", devPort: 3300, env: process.env.NEXT_PUBLIC_STUDIO_URL },
  { id: "pulse", name: "Pulse", tagline: "Keep YPF running and safe: services, credits and security", icon: Activity, status: "soon", url: "https://pulse.ypfafrica.org", devPort: 3400, env: process.env.NEXT_PUBLIC_PULSE_URL },
]

/** Where an app lives: its env override, localhost in development, else production. */
export function suiteUrl(app: SuiteApp, path = ""): string {
  if (app.env) return `${app.env.replace(/\/$/, "")}${path}`
  if (typeof window !== "undefined" && /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)) return `http://localhost:${app.devPort}${path}`
  return `${app.url}${path}`
}
