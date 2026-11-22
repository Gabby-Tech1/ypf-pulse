"use client"

/**
 * In-app confirmation modal (instead of the browser's confirm()):
 *   const confirm = useConfirm()
 *   if (await confirm({ title: "Delete this design?", description: "…", confirmLabel: "Delete", tone: "danger" })) …
 */
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react"
import { AlertTriangle, HelpCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

export interface ConfirmOptions {
  title: string
  description?: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  /** "danger" for things that delete or can't be undone. */
  tone?: "danger" | "default"
}
type Ask = (o: ConfirmOptions) => Promise<boolean>
const Ctx = createContext<Ask | null>(null)

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [opts, setOpts] = useState<ConfirmOptions | null>(null)
  const resolver = useRef<((v: boolean) => void) | null>(null)
  const ask = useCallback<Ask>((o) => new Promise<boolean>((res) => { resolver.current?.(false); resolver.current = res; setOpts(o) }), [])
  const close = (v: boolean) => { resolver.current?.(v); resolver.current = null; setOpts(null) }
  const danger = opts?.tone === "danger"
  return (
    <Ctx.Provider value={ask}>
      {children}
      <Dialog open={!!opts} onOpenChange={(v) => !v && close(false)}>
        <DialogContent className="sm:max-w-md" onKeyDown={(e) => { if (e.key === "Enter" && !danger) { e.preventDefault(); close(true) } }}>
          <DialogHeader className="flex-row items-start gap-3 space-y-0 text-left">
            <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-full", danger ? "bg-[color:var(--destructive)]/10 text-[color:var(--destructive)]" : "bg-primary/10 text-primary")}>{danger ? <AlertTriangle className="size-5" /> : <HelpCircle className="size-5" />}</span>
            <div className="space-y-1.5">
              <DialogTitle>{opts?.title}</DialogTitle>
              {opts?.description && <DialogDescription>{opts.description}</DialogDescription>}
            </div>
          </DialogHeader>
          <DialogFooter>
            {/* Dangerous actions start focused on Cancel, so a stray Enter can't delete anything. */}
            <Button variant="outline" autoFocus={danger} onClick={() => close(false)}>{opts?.cancelLabel ?? "Cancel"}</Button>
            <Button variant={danger ? "destructive" : "default"} autoFocus={!danger} onClick={() => close(true)}>{opts?.confirmLabel ?? "Confirm"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Ctx.Provider>
  )
}

export function useConfirm(): Ask {
  const v = useContext(Ctx)
  if (!v) throw new Error("useConfirm must be used inside ConfirmProvider")
  return v
}
