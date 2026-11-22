"use client"

/**
 * Every approval-PIN journey on the phone pad:
 *   confirm  enter the PIN to approve or move money
 *   setup    authenticator code → choose 4 or 6 digits → confirm  (first time)
 *   change   current PIN → new → confirm
 *   reset    authenticator code → new → confirm  (forgotten or locked)
 */
import { useEffect, useState } from "react"
import { KeyRound, ShieldCheck, Smartphone } from "lucide-react"
import { OtpInput } from "@/components/otp-input"
import { PinPad } from "@/components/pin-pad"
import { auth, DATA_SOURCE } from "@/lib/data"
import { errorMessage } from "@/lib/api-error"
import { DEMO_MFA_CODE } from "@/lib/mock/seed"
import { cn } from "@/lib/utils"

export type PinFlowMode = "confirm" | "setup" | "change" | "reset"
type Stage = "enter" | "auth" | "current" | "new" | "repeat"

export function PinFlow({ mode: initialMode, purpose, onDone, onCancel }: { mode: PinFlowMode; purpose?: string; onDone: () => void; onCancel: () => void }) {
  const [mode, setMode] = useState<PinFlowMode>(initialMode)
  const [stage, setStage] = useState<Stage>(initialMode === "confirm" ? "enter" : initialMode === "change" ? "current" : "auth")
  const [length, setLength] = useState<4 | 6>(6)
  const [pin, setPin] = useState("")
  const [current, setCurrent] = useState("")
  const [chosen, setChosen] = useState("")
  const [code, setCode] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [success, setSuccess] = useState(false)
  const [locked, setLocked] = useState(false)

  useEffect(() => {
    auth.pinStatus().then((s) => {
      if (s.length) setLength(s.length)
      if (s.lockedUntil) {
        setLocked(true)
        setError("Your PIN is locked after too many wrong tries.")
      }
    }).catch(() => {})
  }, [])

  const go = (m: PinFlowMode) => {
    setMode(m)
    setStage(m === "confirm" ? "enter" : m === "change" ? "current" : "auth")
    setPin("")
    setChosen("")
    setCode("")
    setError(null)
    setLocked(false)
  }
  const finish = () => {
    setSuccess(true)
    setTimeout(onDone, 550)
  }
  const fail = (e: unknown) => {
    setError(errorMessage(e))
    setPin("")
    if ((e as { code?: string }).code === "PIN_LOCKED") setLocked(true)
  }

  async function onComplete(value: string) {
    setError(null)
    if (stage === "enter") {
      setBusy(true)
      try {
        await auth.verifyPin(value)
        finish()
      } catch (e) {
        fail(e)
      } finally {
        setBusy(false)
      }
    } else if (stage === "current") {
      setCurrent(value)
      setPin("")
      setStage("new")
    } else if (stage === "new") {
      const problem = auth.pinProblem(value)
      if (problem) return fail(new Error(problem))
      setChosen(value)
      setPin("")
      setStage("repeat")
    } else if (stage === "repeat") {
      if (value !== chosen) {
        setChosen("")
        setStage("new")
        return fail(new Error("The PINs didn't match. Start again."))
      }
      setBusy(true)
      try {
        if (mode === "setup") await auth.createPin(value, code)
        else if (mode === "change") await auth.changePin(current, value)
        else await auth.resetPin(code, value)
        if (mode === "reset" && initialMode === "confirm") {
          // Back to the action that needed the PIN.
          setSuccess(false)
          go("confirm")
          return
        }
        finish()
      } catch (e) {
        fail(e)
        setStage(mode === "change" ? "current" : "new")
      } finally {
        setBusy(false)
      }
    }
  }

  // Authenticator step (setup / reset)
  if (stage === "auth") {
    return (
      <div className="space-y-6 rounded-2xl bg-background p-6 shadow-2xl">
        <div className="space-y-2 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-accent text-accent-foreground"><Smartphone className="size-6" /></span>
          <h2 className="text-xl font-semibold tracking-tight">{mode === "setup" ? "Create your approval PIN" : "Reset your approval PIN"}</h2>
          <p className="text-sm text-muted-foreground">{mode === "setup" ? "You'll use it to approve requests and confirm payments. First, confirm it's you with your authenticator app." : "Confirm it's you with your authenticator app, then choose a new PIN."}</p>
        </div>
        <OtpInput value={code} onChange={(v) => { setCode(v); setError(null) }} onComplete={(v) => { setBusy(true); auth.verifyMfa(v).then(() => setStage("new"), (e) => { setError(errorMessage(e)); setCode("") }).finally(() => setBusy(false)) }} invalid={!!error} disabled={busy} />
        {error && <p className="text-center text-sm text-destructive">{error}</p>}
        {DATA_SOURCE === "mock" && <p className="text-center text-xs text-muted-foreground">Demo code: {DEMO_MFA_CODE}</p>}
        <div className="flex justify-center"><button onClick={onCancel} className="text-sm text-muted-foreground hover:text-foreground">Cancel</button></div>
      </div>
    )
  }

  const titles: Record<Exclude<Stage, "auth">, string> = {
    enter: "Enter your approval PIN",
    current: "Enter your current PIN",
    new: mode === "setup" ? "Choose your PIN" : "Choose a new PIN",
    repeat: "Enter it again",
  }
  const subtitle =
    stage === "enter" ? (purpose ? `To ${purpose}` : "To confirm this action")
    : stage === "new" ? "Avoid birthdays and patterns like 1234"
    : stage === "repeat" ? "To make sure it's right"
    : "Then you'll choose a new one"

  return (
    <div className="space-y-2">
      {locked && stage === "enter" ? (
        <div className="space-y-4 rounded-2xl bg-background p-6 text-center shadow-2xl">
          <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-red-50 text-red-600 dark:bg-red-500/10"><KeyRound className="size-6" /></span>
          <h2 className="text-xl font-semibold">PIN locked</h2>
          <p className="text-sm text-muted-foreground">{error ?? "Too many wrong tries."} Reset it with your authenticator app to continue.</p>
          <div className="flex justify-center gap-3">
            <button onClick={onCancel} className="rounded-lg px-4 py-2 text-sm text-muted-foreground hover:bg-muted">Cancel</button>
            <button onClick={() => go("reset")} className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">Reset PIN</button>
          </div>
        </div>
      ) : (
        <PinPad
          length={length}
          value={pin}
          onChange={(v) => { setPin(v); if (v) setError(null) }}
          onComplete={(v) => void onComplete(v)}
          error={error}
          busy={busy}
          success={success}
          icon={stage === "enter" ? <ShieldCheck className="size-6 text-[#FFA552]" /> : <KeyRound className="size-6 text-[#FFA552]" />}
          title={titles[stage]}
          subtitle={subtitle}
          above={
            stage === "new" && (mode === "setup" || mode === "reset" || mode === "change") ? (
              <div className="mx-auto flex w-fit rounded-full bg-white/10 p-0.5 text-xs">
                {([4, 6] as const).map((n) => (
                  <button key={n} type="button" onClick={() => { setLength(n); setPin("") }} className={cn("rounded-full px-3 py-1 font-medium transition-colors", length === n ? "bg-white text-[#2a0f45]" : "text-white/70 hover:text-white")}>
                    {n} digits{n === 6 ? " · safer" : ""}
                  </button>
                ))}
              </div>
            ) : undefined
          }
          footer={
            <div className="mx-auto flex w-fit items-center justify-center gap-4 rounded-full bg-background/95 px-4 py-2 shadow-lg">
              <button onClick={onCancel} className="text-muted-foreground hover:text-foreground">Cancel</button>
              {stage === "enter" && <><span className="text-border">·</span><button onClick={() => go("reset")} className="font-medium text-primary hover:underline">Forgot PIN?</button></>}
            </div>
          }
        />
      )}
    </div>
  )
}
