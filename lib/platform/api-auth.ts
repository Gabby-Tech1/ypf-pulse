/**
 * Real sign-in against ypf-backend, used when NEXT_PUBLIC_DATA_SOURCE=api.
 * Same functions as the demo sign-in (lib/mock), so screens don't change.
 * Keep this file identical in every YPF app.
 *
 *   1. POST /auth/login                     password → session (AAL1)
 *   2. POST /core/mfa/verify                authenticator or recovery code → AAL2
 *      or, first time: POST /core/mfa/totp/enroll, then /core/mfa/totp/confirm
 *   3. GET  /core/me                        who you are and your roles in this app
 *
 * The session is an httpOnly cookie on .ypfafrica.org, so signing in to one
 * YPF app signs you in to all of them.
 *
 * Approvals: there is no separate PIN with the real backend. Sensitive actions
 * ask for a fresh authenticator code (the backend's step-up), so the PIN
 * functions map onto that.
 */
import { ApiError } from "../api-error"

export type SuiteApiAppId = "finance" | "people" | "studio" | "pulse"

const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1").replace(/\/$/, "")

/** fetch() to ypf-backend with the session cookie; unwraps { success, data, message }. */
export async function apiFetch<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: init.method ?? (init.body === undefined ? "GET" : "POST"),
      credentials: "include",
      headers: { Accept: "application/json", ...(init.body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    })
  } catch {
    throw new ApiError("Can't reach YPF right now. Check your connection and try again.", 0, "NETWORK")
  }
  const payload = (res.headers.get("content-type") ?? "").includes("application/json")
    ? ((await res.json().catch(() => null)) as { data?: T; message?: string; code?: string } | null)
    : null
  if (!res.ok) {
    const fallback = res.status === 401 ? "Please sign in." : `Request failed (${res.status})`
    throw new ApiError(payload?.message ?? fallback, res.status, payload?.code)
  }
  return payload?.data as T
}

type AppAccess = { access: boolean; roles: string[]; permissions: string[] }
type CoreMe = {
  constituentId: string
  fullName: string
  email: string
  photoUrl?: string | null
  session: { aal: 1 | 2; mfaVerifiedAt: string | null }
  mfa: { enrolled: boolean }
  apps: Record<SuiteApiAppId | "ums", AppAccess>
}

export type MfaEnrolment = {
  factorId: string
  otpauthUri: string
  secret: string
}

/**
 * How an app confirms approvals and money movements: "pin" = the person's own
 * approval PIN (Finance), "code" = a fresh authenticator code.
 */
export type ApprovalMethod = "pin" | "code"

type PinStatus = { set: boolean; length: 4 | 6 | null; setAt: string | null; lockedUntil: string | null; attemptsLeft: number }

export function createApiAuth<Role extends string>(app: SuiteApiAppId, appName: string, approvals: ApprovalMethod = "code") {
  const noAccess = () =>
    new ApiError(
      `Your account doesn't have access to YPF ${appName} yet. Ask an admin to give you a ${appName} role.`,
      403,
      "NO_APP_ACCESS",
    )

  return {
    async login(email: string, password: string): Promise<{ mfaRequired: boolean; mfaEnrolled: boolean }> {
      const r = await apiFetch<{ security?: { mfaEnrolled: boolean } }>("/auth/login", {
        body: { username: email.trim(), password },
      })
      const me = await apiFetch<CoreMe>("/core/me")
      if (!me.apps[app]?.access) {
        await apiFetch("/auth/logout", { method: "POST" }).catch(() => undefined)
        throw noAccess()
      }
      // Every YPF staff app needs two-step sign-in.
      return { mfaRequired: true, mfaEnrolled: r?.security?.mfaEnrolled ?? me.mfa.enrolled }
    },

    async verifyMfa(code: string): Promise<{ aal: 1 | 2; mfaVerifiedAt: string | null }> {
      const r = await apiFetch<{ session: { aal: 1 | 2; mfaVerifiedAt: string | null } }>("/core/mfa/verify", {
        body: { code: code.replace(/\s/g, "") },
      })
      return { aal: r.session.aal, mfaVerifiedAt: r.session.mfaVerifiedAt }
    },

    /** First-time setup: returns the QR code link and the secret to type in by hand. */
    async enrollMfa(): Promise<MfaEnrolment> {
      const r = await apiFetch<MfaEnrolment>("/core/mfa/totp/enroll", { body: { label: `YPF ${appName}` } })
      return { factorId: r.factorId, otpauthUri: r.otpauthUri, secret: r.secret }
    },

    /** Confirms the first code; returns recovery codes to show once. */
    async confirmMfa(factorId: string, code: string): Promise<{ recoveryCodes: string[] }> {
      const r = await apiFetch<{ recoveryCodes?: string[] }>("/core/mfa/totp/confirm", {
        body: { factorId, code: code.replace(/\s/g, "") },
      })
      return { recoveryCodes: r.recoveryCodes ?? [] }
    },

    async me(): Promise<{
      me: { constituentId: string; fullName: string; email: string; title: string; photoUrl?: string | null; roles: Role[]; apps: string[] }
      session: { aal: 1 | 2; mfaVerifiedAt: string | null }
    } | null> {
      let me: CoreMe
      try {
        me = await apiFetch<CoreMe>("/core/me")
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) return null
        throw err
      }
      const access = me.apps[app]
      if (!access?.access) return null
      return {
        me: { constituentId: me.constituentId, fullName: me.fullName, email: me.email, title: "", photoUrl: me.photoUrl ?? null, roles: access.roles as Role[], apps: Object.entries(me.apps).filter(([, a]) => a.access).map(([id]) => id) },
        session: { aal: me.session.aal, mfaVerifiedAt: me.session.mfaVerifiedAt },
      }
    },

    async logout(): Promise<void> {
      await apiFetch("/auth/logout", { method: "POST" }).catch(() => undefined)
    },

    async requestPasswordReset(email: string): Promise<void> {
      await apiFetch("/auth/forgot-password", { body: { email: email.trim() } })
    },

    // ── Approvals ──
    // "pin": the approval PIN kept by ypf-backend (/core/pin). "code": the
    // 6-digit authenticator code stands in for a PIN.
    approvals,

    async pinStatus(): Promise<{ set: boolean; length: 4 | 6; lockedUntil: string | null; attemptsLeft: number; setAt: string | null }> {
      if (approvals === "code") return { set: true, length: 6, lockedUntil: null, attemptsLeft: 5, setAt: null }
      const s = await apiFetch<PinStatus>("/core/pin")
      return { set: s.set, length: s.length ?? 6, lockedUntil: s.lockedUntil, attemptsLeft: s.attemptsLeft, setAt: s.setAt }
    },
    /** Confirms one action: the approval PIN, or (code apps) the authenticator code. */
    async verifyPin(value: string): Promise<void> {
      if (approvals === "code") {
        await apiFetch("/core/mfa/verify", { body: { code: value.replace(/\s/g, "") } })
        return
      }
      await apiFetch("/core/pin/verify", { body: { pin: value } })
    },
    /** First PIN; call right after verifyMfa (the backend wants a fresh authenticator check). */
    async createPin(pin: string, _authenticatorCode: string): Promise<void> {
      if (approvals === "code") throw new ApiError("Approvals use your authenticator code; there's no separate PIN to set.", 400, "NO_PIN")
      await apiFetch("/core/pin", { body: { pin } })
    },
    async changePin(current: string, next: string): Promise<void> {
      if (approvals === "code") throw new ApiError("Approvals use your authenticator code; there's no separate PIN to change.", 400, "NO_PIN")
      await apiFetch("/core/pin/change", { body: { current, pin: next } })
    },
    /** Forgotten or locked; call right after verifyMfa. */
    async resetPin(_authenticatorCode: string, next: string): Promise<void> {
      if (approvals === "code") throw new ApiError("Approvals use your authenticator code; there's no separate PIN to reset.", 400, "NO_PIN")
      await apiFetch("/core/pin/reset", { body: { pin: next } })
    },
    /** Same rules as the backend, so a weak PIN is caught before it's sent. */
    pinProblem(pin: string): string | null {
      if (!/^(\d{4}|\d{6})$/.test(pin)) return "Use 4 or 6 digits"
      if (/^(\d)\1+$/.test(pin)) return "Don't use the same digit throughout"
      if ("0123456789".includes(pin) || "9876543210".includes(pin)) return "Avoid counting up or down (like 1234)"
      if (pin.length === 6 && pin.slice(0, 3) === pin.slice(3)) return "Avoid repeating patterns (like 123123)"
      return null
    },
  }
}
