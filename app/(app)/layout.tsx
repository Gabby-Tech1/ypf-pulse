"use client"

import { useEffect, type ReactNode } from "react"
import { usePathname, useRouter } from "next/navigation"
import { AppShell } from "@/components/app-shell"
import { ConfirmProvider } from "@/components/confirm"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { isTechnical, P } from "@/lib/permissions"
import { boardAllows } from "@/lib/platform/modules"
import { useSession } from "@/lib/session"

/** Sign-in, then back to the page that was asked for (e.g. a link from the UMS). */
const toLogin = () => {
  const here = window.location.pathname + window.location.search
  return here === "/" ? "/login" : `/login?next=${encodeURIComponent(here)}`
}

/**
 * Everything in YPF Pulse needs a signed-in, two-step-verified session and a
 * Pulse role. Each YPF team works in its own app, so staff without a Pulse role
 * are turned away; board members only see the monthly summary.
 */
export default function SignedInLayout({ children }: { children: ReactNode }) {
  const { status, me, can, signOut } = useSession()
  const router = useRouter()
  const path = usePathname()
  // Board members (Pulse or UMS) and the UMS super admin see only the monthly summary.
  const boardOnly = !!me && !isTechnical(me.roles) && can(P.SUMMARY_READ)
  useEffect(() => {
    if (status === "signed-out" || status === "needs-mfa") router.replace(toLogin())
  }, [status, router])
  useEffect(() => {
    if (boardOnly && me && !boardAllows(path, me.roles, can)) router.replace("/summary")
  }, [boardOnly, me, path, router])
  if (status !== "ready") {
    return <div className="flex min-h-dvh items-center justify-center"><Skeleton className="h-8 w-48" /></div>
  }
  if (me && !isTechnical(me.roles) && !can(P.SUMMARY_READ)) return <NoAccess name={me.fullName.split(" ")[0]} onSignOut={() => void signOut().then(() => router.replace(toLogin()))} />
  return <ConfirmProvider><AppShell>{children}</AppShell></ConfirmProvider>
}

function NoAccess({ name, onSignOut }: { name: string; onSignOut: () => void }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-muted/30 p-6">
      <div className="max-w-md space-y-4 rounded-2xl border bg-card p-8 text-center shadow-sm">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="YPF Africa" className="mx-auto size-14 rounded-full" />
        <h1 className="text-xl font-semibold">YPF Pulse is for the technical team</h1>
        <p className="text-sm text-muted-foreground">Hi {name}, your account doesn&apos;t have a Pulse role. If something isn&apos;t working, check the status page or tell IT. To register your phone or laptop, use <strong>Settings → Security → My devices</strong> in your own YPF app.</p>
        <Button variant="outline" onClick={onSignOut}>Sign out</Button>
      </div>
    </main>
  )
}
