"use client"

import { useState, type FormEvent } from "react"
import Link from "next/link"
import { ArrowLeft, Loader2, MailCheck } from "lucide-react"
import { AuthLayout } from "@/components/auth-layout"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { auth } from "@/lib/data"

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("")
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    await auth.requestPasswordReset(email).catch(() => {})
    setBusy(false)
    setSent(true)
  }

  return (
    <AuthLayout>
      <Link href="/login" className="mb-8 flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Back to sign in</Link>
      {sent ? (
        <div className="space-y-4">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10"><MailCheck className="size-6" /></span>
          <h2 className="text-[28px] font-semibold tracking-tight">Check your email</h2>
          <p className="text-sm text-muted-foreground">If <span className="font-medium text-foreground">{email}</span> has a YPF account, we&apos;ve sent a link to reset the password. It expires in 30 minutes.</p>
          <p className="text-sm text-muted-foreground">Didn&apos;t get it? Check spam, or <button onClick={() => setSent(false)} className="font-medium text-primary hover:underline">try again</button>.</p>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-6">
          <div className="space-y-1.5">
            <h2 className="text-[28px] font-semibold tracking-tight">Reset your password</h2>
            <p className="text-sm text-muted-foreground">Enter your email and we&apos;ll send you a reset link. You&apos;ll still need your authenticator to sign in.</p>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="email" className="text-sm font-medium">Email</label>
            <Input id="email" type="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@ypfafrica.org" className="h-11" />
          </div>
          <Button type="submit" size="lg" className="h-11 w-full" disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : "Send reset link"}</Button>
        </form>
      )}
    </AuthLayout>
  )
}
