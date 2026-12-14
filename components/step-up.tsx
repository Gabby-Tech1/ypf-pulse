"use client"

/**
 * Confirming sensitive actions with the approval PIN.
 *
 * Wrap the action in `withStepUp(action, purpose)`. If the server answers
 * PIN_REQUIRED, the phone pad asks for the PIN; if the person has no PIN
 * yet (PIN_NOT_SET, or the status says so), it walks them through creating
 * one and then asks for it once for the action. Then the action is retried
 * once. The server treats each PIN confirmation as single-use.
 * Requests that aren't wrapped get the same treatment from the request layer.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react"
import { PinFlow, type PinFlowMode } from "@/components/pin-flow"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { ApiError, isStepUpError } from "@/lib/api-error"
import { auth } from "@/lib/data"
import { registerStepUp } from "@/lib/step-up-bridge"
import { useSession } from "@/lib/session"

type WithStepUp = <T>(action: () => Promise<T>, purpose?: string) => Promise<T>
const Ctx = createContext<{ withStepUp: WithStepUp; openPin: (mode: PinFlowMode) => Promise<void> } | null>(null)

export function StepUpProvider({ children }: { children: ReactNode }) {
  const { refresh } = useSession()
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<PinFlowMode>("confirm")
  const [purpose, setPurpose] = useState<string | undefined>()
  const [run, setRun] = useState(0)
  const pending = useRef<{ resolve: () => void; reject: (e: unknown) => void } | null>(null)

  const openPin = useCallback((m: PinFlowMode, why?: string) => {
    setMode(m)
    setPurpose(why)
    setRun((r) => r + 1)
    setOpen(true)
    return new Promise<void>((resolve, reject) => (pending.current = { resolve, reject }))
  }, [])

  /** Which journey a refusal needs: creating the PIN first if there is none, else entering it. */
  const journeyFor = useCallback(async (code: string | undefined): Promise<PinFlowMode> => {
    if (code === "PIN_NOT_SET") return "setup"
    const status = await auth.pinStatus().catch(() => null)
    return status && !status.set ? "setup" : "confirm"
  }, [])

  /** Runs the journey; a brand-new PIN is then entered once for the action that asked for it. */
  const confirmFor = useCallback(
    async (code: string | undefined, why?: string) => {
      const m = await journeyFor(code)
      await openPin(m, why)
      if (m === "setup") await openPin("confirm", why)
    },
    [openPin, journeyFor],
  )

  // Any request the backend refuses for want of the PIN opens the pad (lib/api/http.ts).
  useEffect(() => {
    registerStepUp((code) => confirmFor(code))
    return () => registerStepUp(null)
  }, [confirmFor])

  const withStepUp = useCallback<WithStepUp>(
    async (action, why) => {
      try {
        return await action()
      } catch (e) {
        if (!isStepUpError(e) || (e as ApiError).code === "STEP_UP_CANCELLED") throw e
        await confirmFor((e as ApiError).code, why)
        return action()
      }
    },
    [confirmFor],
  )

  const done = () => {
    setOpen(false)
    void refresh()
    pending.current?.resolve()
  }
  const cancel = () => {
    setOpen(false)
    // A recognised, quiet error: screens treat it like any unfinished PIN step (no error message, no crash).
    pending.current?.reject(new ApiError("PIN not entered", 0, "STEP_UP_CANCELLED"))
  }

  return (
    <Ctx.Provider value={{ withStepUp, openPin: (m) => openPin(m) }}>
      {children}
      <Dialog open={open} onOpenChange={(o) => !o && cancel()}>
        <DialogContent className="border-0 bg-transparent p-0 shadow-none sm:max-w-[380px]" showCloseButton={false}>
          <DialogTitle className="sr-only">Approval PIN</DialogTitle>
          <DialogDescription className="sr-only">Enter your approval PIN{purpose ? ` to ${purpose}` : ""}.</DialogDescription>
          <PinFlow key={run} mode={mode} purpose={purpose} onDone={done} onCancel={cancel} />
        </DialogContent>
      </Dialog>
    </Ctx.Provider>
  )
}

export function useStepUp(): WithStepUp {
  const v = useContext(Ctx)
  if (!v) throw new Error("useStepUp must be used inside StepUpProvider")
  return v.withStepUp
}

/** Open a PIN journey directly (Security settings: create, change, reset). */
export function usePinFlow() {
  const v = useContext(Ctx)
  if (!v) throw new Error("usePinFlow must be used inside StepUpProvider")
  return v.openPin
}
