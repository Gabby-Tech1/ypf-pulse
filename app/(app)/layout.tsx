"use client"

import { useEffect, type ReactNode } from "react"
import { usePathname, useRouter } from "next/navigation"
import { AppShell } from "@/components/app-shell"
import { ConfirmProvider } from "@/components/confirm"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useSession } from "@/lib/session"

/**
 * Everything in YPF Pulse needs a signed-in, two-step-verified session and a
 * Pulse role. Each YPF team works in its own app, so staff without a Pulse role
 * are turned away; board members only see the monthly summary.
 */
export default function SignedInLayout({ children }: { children: ReactNode }) {
  const { status, me, signOut } = useSession()
  const router = useRouter()
  const path = usePathname()
  const tech = !!me?.roles.some((r) => r !== "pulse.board_viewer")
  const boardOnly = !!me && !tech && me.roles.includes("pulse.board_viewer")
  useEffect(() => {
    if (status === "signed-out" || status === "needs-mfa") router.replace("/login")
  }, [status, router])
  useEffect(() => {
    if (boardOnly && !["/summary", "/notifications", "/clock"].includes(path)) router.replace("/summary")
  }, [boardOnly, path, router])
  if (status !== "ready") {
    return <div className="flex min-h-dvh items-center justify-center"><Skeleton className="h-8 w-48" /></div>
  }
  if (me && !me.roles.length) return <NoAccess name={me.fullName.split(" ")[0]} onSignOut={() => void signOut().then(() => router.replace("/login"))} />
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
