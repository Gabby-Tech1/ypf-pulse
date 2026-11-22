/**
 * In-browser stand-in for the shared backend core (login, two-step sign-in,
 * approval PIN, audit trail, notifications). Same rules as the Finance app's
 * mock, because in production both apps use the same core endpoints.
 */
import { ApiError } from "../api-error"
import type { AppNotification, AuditEvent, Me, Role, SessionState } from "../types"
import { DEMO_MFA_CODE, DEMO_PASSWORD, DEMO_RECOVERY_CODE, DEMO_USERS } from "./seed"

const SESSION_KEY = "ypf-pulse.mock.session"
const PIN_KEY = "ypf-pulse.mock.pins"
const CORE_KEY = "ypf-pulse.mock.core"
const PIN_WINDOW_MS = 90_000
const PIN_TRIES = 5
const PIN_LOCK_MIN = 15

export const latency = () => new Promise((r) => setTimeout(r, 140 + Math.random() * 180))

// ─── Session ────────────────────────────────────────────────────────────────

export interface MockSession {
  constituentId: string
  aal: 1 | 2
  mfaVerifiedAt: string | null
  pinVerifiedAt?: string | null
}
function readSession(): MockSession | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY)
    return raw ? (JSON.parse(raw) as MockSession) : null
  } catch {
    return null
  }
}
function writeSession(s: MockSession | null) {
  try {
    if (s) window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(s))
    else window.sessionStorage.removeItem(SESSION_KEY)
  } catch {
    /* ignore */
  }
}
export function requireAal2(): MockSession {
  const s = readSession()
  if (!s) throw new ApiError("Please sign in.", 401, "UNAUTHENTICATED")
  if (s.aal < 2) throw new ApiError("Confirm it's you with your authenticator app.", 403, "MFA_REQUIRED")
  return s
}
export const rolesOf = (id: string): Role[] => DEMO_USERS.find((u) => u.constituentId === id)?.roles ?? []
export const has = (s: MockSession, ...roles: Role[]) => roles.some((r) => rolesOf(s.constituentId).includes(r))
export function requireRole(s: MockSession, ...roles: Role[]) {
  if (!has(s, ...roles)) throw new ApiError("You don't have permission to do that.", 403, "FORBIDDEN")
}

// ─── Audit and notifications (kept together; same store) ────────────────────

interface CoreStore { audit: AuditEvent[]; notifications: AppNotification[] }
let core: CoreStore | null = null
function loadCore(): CoreStore {
  if (core) return core
  try {
    core = JSON.parse(window.localStorage.getItem(CORE_KEY) ?? "null") as CoreStore | null
  } catch {
    core = null
  }
  core ??= { audit: [], notifications: [] }
  return core
}
function saveCore() {
  try {
    window.localStorage.setItem(CORE_KEY, JSON.stringify(core))
  } catch {
    /* ignore */
  }
}
export function resetCore() {
  core = { audit: [], notifications: [] }
  saveCore()
}

/** Append-only, hash-chained (each entry sealed to the one before). */
export async function audit(actor: string, action: string, target: string, detail: string | null, reason: string | null = null) {
  const c = loadCore()
  const prev = c.audit[0]?.hash ?? "genesis"
  const at = new Date().toISOString()
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${prev}|${at}|${actor}|${action}|${target}|${detail ?? ""}|${reason ?? ""}`))
  const hash = [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("")
  c.audit.unshift({ id: crypto.randomUUID(), at, actor, action, target, detail, reason, hash })
  c.audit = c.audit.slice(0, 500)
  saveCore()
}
export const auditLog = () => loadCore().audit

export function notify(to: string | null | undefined, n: { title: string; body?: string | null; href?: string | null; tone?: AppNotification["tone"] }) {
  if (!to) return
  const c = loadCore()
  c.notifications = [{ id: crypto.randomUUID(), to, at: new Date().toISOString(), title: n.title, body: n.body ?? null, href: n.href ?? null, read: false, tone: n.tone }, ...c.notifications].slice(0, 400)
  saveCore()
}
export function notifyRole(role: Role, n: Parameters<typeof notify>[1], except?: string) {
  for (const u of DEMO_USERS.filter((x) => x.roles.includes(role) && x.constituentId !== except)) notify(u.constituentId, n)
}
export async function myNotifications(): Promise<AppNotification[]> {
  await latency()
  const s = requireAal2()
  return JSON.parse(JSON.stringify(loadCore().notifications.filter((n) => n.to === s.constituentId))) as AppNotification[]
}
export async function markRead(ids?: string[]) {
  const s = requireAal2()
  for (const n of loadCore().notifications) if (n.to === s.constituentId && (!ids || ids.includes(n.id))) n.read = true
  saveCore()
}

// ─── Approval PIN ───────────────────────────────────────────────────────────

interface PinRecord { salt: string; hash: string; length: 4 | 6; failed: number; lockedUntil: string | null; setAt: string }
function readPins(): Record<string, PinRecord> {
  try {
    return JSON.parse(window.localStorage.getItem(PIN_KEY) ?? "{}") as Record<string, PinRecord>
  } catch {
    return {}
  }
}
function writePins(p: Record<string, PinRecord>) {
  try {
    window.localStorage.setItem(PIN_KEY, JSON.stringify(p))
  } catch {
    /* ignore */
  }
}
async function hashPin(salt: string, pin: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt}:${pin}`))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("")
}
const COMMON = new Set(["1234", "0000", "1111", "1212", "7777", "2000", "4444", "2222", "9999", "3333", "5555", "6666", "1122", "4321", "2580", "123456", "654321", "111111", "000000", "123123", "112233", "121212", "666666", "222222", "999999", "555555", "777777", "888888"])
function pinProblem(pin: string): string | null {
  if (!/^(\d{4}|\d{6})$/.test(pin)) return "Use 4 or 6 digits."
  if (/^(\d)\1+$/.test(pin)) return "Don't use the same digit repeated."
  const d = [...pin].map(Number)
  const step = d[1] - d[0]
  if (Math.abs(step) === 1 && d.every((x, i) => i === 0 || x - d[i - 1] === step)) return "Don't use a sequence like 1234."
  if (COMMON.has(pin)) return "That PIN is too common. Choose one that's hard to guess."
  return null
}
const lockMessage = (r: PinRecord) => `Too many wrong tries. Your PIN is locked for ${Math.max(1, Math.ceil((Date.parse(r.lockedUntil!) - Date.now()) / 60_000))} more minutes. You can reset it with your authenticator app.`
function requireAuthenticator(code: string) {
  if (code.replace(/\s/g, "") !== DEMO_MFA_CODE) throw new ApiError("That authenticator code didn't work.", 401, "MFA_INVALID")
}
/** Approvals, pay and bank changes: a fresh, single-use PIN confirmation. */
export function requireStepUp(s: MockSession) {
  if (!readPins()[s.constituentId]) throw new ApiError("Create your approval PIN to approve and confirm sensitive changes.", 403, "PIN_NOT_SET")
  if (!s.pinVerifiedAt || Date.now() - Date.parse(s.pinVerifiedAt) > PIN_WINDOW_MS) throw new ApiError("Enter your approval PIN to continue.", 403, "PIN_REQUIRED")
  writeSession({ ...s, pinVerifiedAt: null })
}

export const mockAuth = {
  async login(email: string, password: string): Promise<{ mfaRequired: boolean }> {
    await latency()
    const u = DEMO_USERS.find((x) => x.email.toLowerCase() === email.trim().toLowerCase())
    if (!u || password !== DEMO_PASSWORD) throw new ApiError("Email or password is incorrect.", 401, "INVALID_CREDENTIALS")
    writeSession({ constituentId: u.constituentId, aal: 1, mfaVerifiedAt: null })
    return { mfaRequired: true }
  },
  async verifyMfa(code: string): Promise<SessionState> {
    await latency()
    const s = readSession()
    if (!s) throw new ApiError("Please sign in.", 401, "UNAUTHENTICATED")
    const c = code.replace(/\s/g, "").toUpperCase()
    if (c !== DEMO_MFA_CODE && c !== DEMO_RECOVERY_CODE) throw new ApiError("That code didn't work. Check your authenticator app and try again.", 401, "MFA_INVALID")
    const next = { ...s, aal: 2 as const, mfaVerifiedAt: new Date().toISOString() }
    writeSession(next)
    return { aal: next.aal, mfaVerifiedAt: next.mfaVerifiedAt }
  },
  async me(): Promise<{ me: Me; session: SessionState } | null> {
    await latency()
    const s = readSession()
    if (!s) return null
    const u = DEMO_USERS.find((x) => x.constituentId === s.constituentId)
    if (!u) return null
    return { me: { constituentId: u.constituentId, fullName: u.fullName, email: u.email, title: u.title, roles: u.roles }, session: { aal: s.aal, mfaVerifiedAt: s.mfaVerifiedAt } }
  },
  async logout() {
    writeSession(null)
  },
  async pinStatus() {
    const s = requireAal2()
    const r = readPins()[s.constituentId]
    const locked = r?.lockedUntil && Date.parse(r.lockedUntil) > Date.now() ? r.lockedUntil : null
    return { set: !!r, length: r?.length ?? null, lockedUntil: locked, attemptsLeft: r ? PIN_TRIES - r.failed : PIN_TRIES, setAt: r?.setAt ?? null }
  },
  async createPin(pin: string, authenticatorCode: string): Promise<void> {
    await latency()
    const s = requireAal2()
    const pins = readPins()
    if (pins[s.constituentId]) throw new ApiError("You already have a PIN.", 409, "PIN_EXISTS")
    requireAuthenticator(authenticatorCode)
    const problem = pinProblem(pin)
    if (problem) throw new ApiError(problem, 422, "WEAK_PIN")
    const salt = crypto.randomUUID()
    pins[s.constituentId] = { salt, hash: await hashPin(salt, pin), length: pin.length as 4 | 6, failed: 0, lockedUntil: null, setAt: new Date().toISOString() }
    writePins(pins)
    await audit(s.constituentId, "pin.created", "Approval PIN", `${pin.length} digits`)
    writeSession({ ...s, pinVerifiedAt: new Date().toISOString() })
  },
  async verifyPin(pin: string): Promise<void> {
    await new Promise((r) => setTimeout(r, 300))
    const s = requireAal2()
    const pins = readPins()
    const r = pins[s.constituentId]
    if (!r) throw new ApiError("Create your approval PIN first.", 403, "PIN_NOT_SET")
    if (r.lockedUntil && Date.parse(r.lockedUntil) > Date.now()) throw new ApiError(lockMessage(r), 423, "PIN_LOCKED")
    if ((await hashPin(r.salt, pin)) !== r.hash) {
      r.failed += 1
      if (r.failed >= PIN_TRIES) {
        r.lockedUntil = new Date(Date.now() + PIN_LOCK_MIN * 60_000).toISOString()
        r.failed = 0
        writePins(pins)
        await audit(s.constituentId, "pin.locked", "Approval PIN", "Too many wrong tries")
        throw new ApiError(lockMessage(r), 423, "PIN_LOCKED")
      }
      writePins(pins)
      const left = PIN_TRIES - r.failed
      throw new ApiError(`Wrong PIN. ${left} ${left === 1 ? "try" : "tries"} left before it locks.`, 401, "PIN_INVALID")
    }
    r.failed = 0
    r.lockedUntil = null
    writePins(pins)
    writeSession({ ...s, pinVerifiedAt: new Date().toISOString() })
  },
  async changePin(current: string, next: string): Promise<void> {
    await mockAuth.verifyPin(current)
    const s = requireAal2()
    writeSession({ ...s, pinVerifiedAt: null })
    const problem = pinProblem(next)
    if (problem) throw new ApiError(problem, 422, "WEAK_PIN")
    const pins = readPins()
    const salt = crypto.randomUUID()
    pins[s.constituentId] = { salt, hash: await hashPin(salt, next), length: next.length as 4 | 6, failed: 0, lockedUntil: null, setAt: new Date().toISOString() }
    writePins(pins)
    await audit(s.constituentId, "pin.changed", "Approval PIN", `${next.length} digits`)
  },
  async resetPin(authenticatorCode: string, next: string): Promise<void> {
    await latency()
    const s = requireAal2()
    requireAuthenticator(authenticatorCode)
    const problem = pinProblem(next)
    if (problem) throw new ApiError(problem, 422, "WEAK_PIN")
    const pins = readPins()
    const salt = crypto.randomUUID()
    pins[s.constituentId] = { salt, hash: await hashPin(salt, next), length: next.length as 4 | 6, failed: 0, lockedUntil: null, setAt: new Date().toISOString() }
    writePins(pins)
    await audit(s.constituentId, "pin.reset", "Approval PIN", "Reset with authenticator app")
  },
  pinProblem,
  async requestPasswordReset(email: string): Promise<void> {
    await latency()
    void email
  },
}
