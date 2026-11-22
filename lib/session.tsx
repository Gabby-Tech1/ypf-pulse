"use client"

/**
 * Who is signed in, whether they've passed two-step sign-in (AAL2), and what
 * they may see. People needs AAL2 for everything; sensitive actions also
 * need a fresh step-up (see components/step-up.tsx).
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import { auth } from "./data"
import { permissionsFor, type Permission } from "./permissions"
import type { Me, SessionState } from "./types"

type Status = "loading" | "signed-out" | "needs-mfa" | "ready"

interface SessionValue {
  status: Status
  me: Me | null
  session: SessionState | null
  can: (p: Permission) => boolean
  refresh: () => Promise<void>
  signOut: () => Promise<void>
}

const Ctx = createContext<SessionValue | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>("loading")
  const [me, setMe] = useState<Me | null>(null)
  const [session, setSession] = useState<SessionState | null>(null)

  const refresh = useCallback(async () => {
    const r = await auth.me().catch(() => null)
    setMe(r?.me ?? null)
    setSession(r?.session ?? null)
    setStatus(!r ? "signed-out" : r.session.aal < 2 ? "needs-mfa" : "ready")
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const signOut = useCallback(async () => {
    await auth.logout()
    setMe(null)
    setSession(null)
    setStatus("signed-out")
  }, [])

  const value = useMemo<SessionValue>(() => {
    const perms = permissionsFor(me?.roles ?? [])
    return { status, me, session, can: (p) => perms.has(p), refresh, signOut }
  }, [status, me, session, refresh, signOut])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useSession(): SessionValue {
  const v = useContext(Ctx)
  if (!v) throw new Error("useSession must be used inside SessionProvider")
  return v
}
