/**
 * Clocking in from YPF Pulse. Every YPF staff member clocks in from
 * their own app with the same proof as YPF People (a selfie taken there and
 * then, and their location checked against YPF's work sites). Every clock-in
 * goes to HR in YPF People, where timesheets fill themselves for payroll and
 * Finance. Staff see only their own days.
 *
 * Demo: kept in this browser. With the shared backend these call
 * `POST /api/v1/hr/clock/in`, `POST /api/v1/hr/clock/out` and
 * `GET /api/v1/hr/clock/me` (the app is sent as `Pulse`).
 */
import { ApiError } from "@/lib/api-error"

export type Site = "OFFICE" | "FIELD" | "REMOTE"
export interface ClockProof { photo: string | null; lat: number | null; lng: number | null; accuracy: number | null; siteName: string | null; distanceM: number | null; device: string }
export interface ClockEntry { id: string; userId: string; app: string; date: string; in: string; out: string | null; site: Site; place: string; late: boolean; proofIn: ClockProof; proofOut?: ClockProof; flags: string[] }
export interface WorkSite { id: string; name: string; lat: number; lng: number; radiusM: number; kind: "OFFICE" | "PARTNER" }

/** The same rules and sites HR sets in YPF People (Settings → Attendance). */
export const POLICY = { requirePhoto: true, requireLocation: true, officeRadiusM: 150, maxAccuracyM: 100, keepPhotosDays: 30, lateAfter: "09:15" }
export const SITES: WorkSite[] = [
  { id: "s-office", name: "YPF office, East Legon", lat: 5.6357, lng: -0.1612, radiusM: 150, kind: "OFFICE" },
  { id: "s-legon", name: "University of Ghana, Legon (partner)", lat: 5.6506, lng: -0.1869, radiusM: 900, kind: "PARTNER" },
  { id: "s-ucc", name: "University of Cape Coast (partner)", lat: 5.1153, lng: -1.2905, radiusM: 1200, kind: "PARTNER" },
]

const KEY = "ypf-pulse.clock.v1"
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` }
const wait = () => new Promise((r) => setTimeout(r, 200 + Math.random() * 150))
function read(): ClockEntry[] { try { return JSON.parse(window.localStorage.getItem(KEY) ?? "[]") as ClockEntry[] } catch { return [] } }
function write(list: ClockEntry[]) { try { window.localStorage.setItem(KEY, JSON.stringify(list.slice(0, 120))) } catch { throw new ApiError("Couldn't save: your browser storage is full", 507) } }

function metres(aLat: number, aLng: number, bLat: number, bLng: number) {
  const R = 6_371_000, rad = Math.PI / 180
  const x = Math.sin(((bLat - aLat) * rad) / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(((bLng - aLng) * rad) / 2) ** 2
  return Math.round(2 * R * Math.asin(Math.sqrt(x)))
}
function proofFor(input: { photo: string | null; lat: number | null; lng: number | null; accuracy: number | null; device: string }): ClockProof {
  let siteName: string | null = null, distanceM: number | null = null
  if (input.lat !== null && input.lng !== null) {
    const near = SITES.map((x) => ({ x, m: metres(input.lat!, input.lng!, x.lat, x.lng) })).sort((a, b) => a.m - b.m)[0]
    if (near) { siteName = near.x.name; distanceM = near.m }
  }
  return { photo: input.photo, lat: input.lat, lng: input.lng, accuracy: input.accuracy === null ? null : Math.round(input.accuracy), siteName, distanceM, device: input.device.slice(0, 60) }
}
function flagsFor(site: Site, p: ClockProof): string[] {
  const flags: string[] = []
  if (!p.photo) flags.push("No selfie")
  if (p.lat === null && site !== "REMOTE") flags.push("No location shared")
  if (p.accuracy !== null && p.accuracy > POLICY.maxAccuracyM) flags.push(`Location is rough (±${p.accuracy} m)`)
  const office = SITES.find((x) => x.kind === "OFFICE")
  if (site === "OFFICE" && office && p.lat !== null && p.lng !== null) {
    const m = metres(p.lat, p.lng, office.lat, office.lng)
    if (m > POLICY.officeRadiusM) flags.push(`${m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m} m`} from the office when clocking in as 'Office'`)
  }
  return flags
}

const demoClock = {
  async today(me: { constituentId: string }) {
    await wait()
    const mine = read().filter((c) => c.userId === me.constituentId).sort((a, b) => b.date.localeCompare(a.date))
    return { today: mine.find((c) => c.date === today()) ?? null, recent: mine.slice(0, 14), sites: SITES, policy: POLICY }
  },
  async clockIn(me: { constituentId: string }, input: { site: Site; place: string; photo: string | null; lat: number | null; lng: number | null; accuracy: number | null; device: string }): Promise<ClockEntry> {
    await wait()
    const list = read()
    if (list.some((c) => c.userId === me.constituentId && c.date === today())) throw new ApiError("You've already clocked in today", 409)
    if (POLICY.requirePhoto && !input.photo) throw new ApiError("Take a selfie to clock in", 422, "PHOTO_REQUIRED")
    if (POLICY.requireLocation && input.site !== "REMOTE" && (input.lat === null || input.lng === null)) throw new ApiError("Allow location so we can confirm where you are", 422, "LOCATION_REQUIRED")
    if (input.site === "FIELD" && input.place.trim().length < 3) throw new ApiError("Say where you're working", 422)
    const proof = proofFor(input)
    const now = new Date()
    const [lh, lm] = POLICY.lateAfter.split(":").map(Number)
    const entry: ClockEntry = { id: `ck-${Date.now().toString(36)}`, userId: me.constituentId, app: "Pulse", date: today(), in: now.toISOString(), out: null, site: input.site, place: input.place.trim() || (input.site === "OFFICE" ? proof.siteName ?? "YPF office" : input.site === "REMOTE" ? "Working from home" : "Field"), late: now.getHours() * 60 + now.getMinutes() > lh * 60 + lm, proofIn: proof, flags: flagsFor(input.site, proof) }
    write([entry, ...list])
    return entry
  },
  async clockOut(me: { constituentId: string }, input: { photo: string | null; lat: number | null; lng: number | null; accuracy: number | null; device: string }): Promise<ClockEntry> {
    await wait()
    const list = read()
    const c = list.find((x) => x.userId === me.constituentId && x.date === today())
    if (!c || c.out) throw new ApiError("Clock in first", 409)
    if (POLICY.requireLocation && c.site !== "REMOTE" && (input.lat === null || input.lng === null)) throw new ApiError("Allow location so we can confirm where you are", 422, "LOCATION_REQUIRED")
    c.out = new Date().toISOString()
    c.proofOut = proofFor(input)
    c.flags = [...c.flags, ...flagsFor(c.site, c.proofOut).map((f) => `On clock-out: ${f}`)]
    write(list)
    return c
  },
}


/**
 * The real thing: ypf-backend's YPF People clock (`/api/v1/hr/clock/*`). The
 * server checks the selfie, works out the nearest site, the distance,
 * lateness and flags itself. Used when NEXT_PUBLIC_DATA_SOURCE=api.
 * A member who isn't staff gets 403 NOT_STAFF (the clock button hides).
 */
const CLOCK_API = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1").replace(/\/$/, "")
async function clockApi<T>(path: string, body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${CLOCK_API}/hr/clock${path}`, {
      method: body === undefined ? "GET" : "POST",
      credentials: "include",
      headers: { Accept: "application/json", ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError("Can't reach YPF right now. Check your connection and try again.", 0, "NETWORK")
  }
  const json = (await res.json().catch(() => null)) as { data?: T; message?: string; code?: string } | null
  if (!res.ok) throw new ApiError(json?.message ?? `Request failed (${res.status})`, res.status, json?.code ?? (res.status === 403 ? "NOT_STAFF" : undefined))
  return json?.data as T
}
type ClockInInput = Parameters<typeof demoClock.clockIn>[1]
type ClockOutInput = Parameters<typeof demoClock.clockOut>[1]
const apiClock = {
  today: (_me: { constituentId: string }) =>
    clockApi<{ today: ClockEntry | null; recent: ClockEntry[]; sites: WorkSite[]; policy: typeof POLICY }>("/me"),
  clockIn: (_me: { constituentId: string }, input: ClockInInput) => clockApi<ClockEntry>("/in", { app: "PULSE", ...input }),
  clockOut: (_me: { constituentId: string }, input: ClockOutInput) => clockApi<ClockEntry>("/out", input),
}

export const clock: typeof demoClock = process.env.NEXT_PUBLIC_DATA_SOURCE === "api" ? apiClock : demoClock

/** Hours worked, less an hour for lunch when the day is over 5 hours (the same rule HR's timesheets use). */
export function workedHours(c: { in: string; out: string | null }, now = Date.now()) {
  const end = c.out ? Date.parse(c.out) : now
  const h = (end - Date.parse(c.in)) / 3_600_000
  return Math.max(0, h > 5 ? h - 1 : h)
}
