"use client"

import { useEffect, useState, type FormEvent } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, Eye, EyeOff, KeyRound, Loader2, Smartphone } from "lucide-react"
import { AuthLayout } from "@/components/auth-layout"
import { OtpInput } from "@/components/otp-input"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { auth, DATA_SOURCE } from "@/lib/data"
import { errorMessage } from "@/lib/api-error"
import { DEMO_MFA_CODE, DEMO_PASSWORD, DEMO_RECOVERY_CODE, DEMO_USERS } from "@/lib/mock/seed"
import { ROLE_LABELS } from "@/lib/permissions"
import { useSession } from "@/lib/session"

type Step = "password" | "code" | "recovery"

export default function LoginPage() {
  const router = useRouter()
  const { status, refresh } = useSession()
  const [step, setStep] = useState<Step>("password")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPw, setShowPw] = useState(false)
  const [code, setCode] = useState("")
  const [recovery, setRecovery] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (status === "ready") router.replace("/")
    if (status === "needs-mfa") setStep("code")
  }, [status, router])

  async function submitPassword(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await auth.login(email, password)
      setStep("code")
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function verify(value: string) {
    setBusy(true)
    setError(null)
    try {
      await auth.verifyMfa(value)
      await refresh()
      router.replace("/")
    } catch (err) {
      setError(errorMessage(err))
      setCode("")
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout>
      {step === "password" && (
        <form onSubmit={submitPassword} className="space-y-6">
          <div className="space-y-1.5">
            <h2 className="text-[28px] font-semibold tracking-tight">Welcome back</h2>
            <p className="text-sm text-muted-foreground">Sign in with your YPF account.</p>
          </div>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="email" className="text-sm font-medium">Email</label>
              <Input id="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@ypfafrica.org" className="h-11" />
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="password" className="text-sm font-medium">Password</label>
                <Link href="/forgot-password" className="text-xs font-medium text-primary hover:underline">Forgot password?</Link>
              </div>
              <div className="relative">
                <Input id="password" type={showPw ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="h-11 pr-11" />
                <button type="button" onClick={() => setShowPw((s) => !s)} aria-label={showPw ? "Hide password" : "Show password"} className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground">
                  {showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>
          </div>
          {error && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
          <Button type="submit" size="lg" className="h-11 w-full" disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : "Continue"}</Button>

          {DATA_SOURCE === "mock" && (
            <div className="space-y-2 rounded-xl border border-dashed p-3">
              <p className="px-1 text-xs font-medium text-muted-foreground">Demo accounts · password {DEMO_PASSWORD}</p>
              <div className="grid grid-cols-2 gap-1">
                {DEMO_USERS.map((u) => (
                  <button key={u.constituentId} type="button" onClick={() => { setEmail(u.email); setPassword(DEMO_PASSWORD) }} className="rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted">
                    <span className="block truncate font-medium">{u.fullName}</span>
                    <span className="block truncate text-xs text-muted-foreground">{u.roles[0] ? ROLE_LABELS[u.roles[0]] : u.title}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </form>
      )}

      {step === "code" && (
        <div className="space-y-7">
          <button onClick={() => { setStep("password"); setError(null); setCode("") }} className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Back</button>
          <div className="space-y-3">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-accent text-accent-foreground"><Smartphone className="size-6" /></span>
            <h2 className="text-[28px] font-semibold tracking-tight">Check your authenticator</h2>
            <p className="text-sm text-muted-foreground">Enter the 6-digit code from your authenticator app{email && <> for <span className="font-medium text-foreground">{email}</span></>}.</p>
          </div>
          <OtpInput value={code} onChange={(v) => { setCode(v); setError(null) }} onComplete={(v) => void verify(v)} invalid={!!error} disabled={busy} />
          {error && <p role="alert" className="text-center text-sm text-destructive">{error}</p>}
          <Button size="lg" className="h-11 w-full" disabled={busy || code.length !== 6} onClick={() => void verify(code)}>{busy ? <Loader2 className="animate-spin" /> : "Verify and sign in"}</Button>
          <div className="space-y-2 text-center text-sm">
            <button onClick={() => { setStep("recovery"); setError(null) }} className="font-medium text-primary hover:underline">Lost your phone? Use a recovery code</button>
            {DATA_SOURCE === "mock" && <p className="text-xs text-muted-foreground">Demo code: {DEMO_MFA_CODE}</p>}
          </div>
        </div>
      )}

      {step === "recovery" && (
        <form onSubmit={(e) => { e.preventDefault(); void verify(recovery) }} className="space-y-7">
          <button type="button" onClick={() => { setStep("code"); setError(null) }} className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Use authenticator instead</button>
          <div className="space-y-3">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-accent text-accent-foreground"><KeyRound className="size-6" /></span>
            <h2 className="text-[28px] font-semibold tracking-tight">Use a recovery code</h2>
            <p className="text-sm text-muted-foreground">Enter one of the recovery codes you saved when you set up two-step sign-in. Each code works once.</p>
          </div>
          <Input autoFocus value={recovery} onChange={(e) => setRecovery(e.target.value.toUpperCase())} placeholder="XXXX-XXXX" className="h-12 text-center font-mono text-lg tracking-[0.3em]" aria-label="Recovery code" aria-invalid={!!error} />
          {error && <p role="alert" className="text-center text-sm text-destructive">{error}</p>}
          <Button type="submit" size="lg" className="h-11 w-full" disabled={busy || recovery.replace(/\W/g, "").length < 8}>{busy ? <Loader2 className="animate-spin" /> : "Sign in"}</Button>
          <p className="text-center text-xs text-muted-foreground">No codes left? Ask the Finance Director or an admin to reset your two-step sign-in.{DATA_SOURCE === "mock" && <> Demo: {DEMO_RECOVERY_CODE}</>}</p>
        </form>
      )}
    </AuthLayout>
  )
}
