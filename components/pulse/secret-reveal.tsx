"use client"

/** A secret (or a code snippet) shown in a dialog with a copy button. Secrets are shown once; snippets can be reopened. */
import { useState } from "react"
import { Check, Copy } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

export function CopyBlock({ label, value, mono = true, className }: { label: string; value: string; mono?: boolean; className?: string }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1800) } catch { toast.error("Couldn't copy. Select the text and copy it by hand.") }
  }
  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex items-center justify-between gap-2"><p className="text-xs font-medium text-muted-foreground">{label}</p><Button type="button" size="sm" variant="ghost" className="h-7 gap-1.5 px-2 text-xs" onClick={copy}>{copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}{copied ? "Copied" : "Copy"}</Button></div>
      <pre className={cn("max-h-72 overflow-auto rounded-lg border bg-muted/60 p-3 text-xs leading-relaxed whitespace-pre-wrap break-all select-all", mono && "font-mono")}>{value}</pre>
    </div>
  )
}

export function SecretDialog({ title, description, secret, secretLabel = "Secret", extras, onClose }: { title: string; description: string; secret: string; secretLabel?: string; extras?: { label: string; value: string }[]; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      {/* A secret is shown once, so only the button closes it (a stray click or key press must not lose it). */}
      <DialogContent className="sm:max-w-xl" onInteractOutside={(e) => e.preventDefault()} onEscapeKeyDown={(e) => e.preventDefault()} showCloseButton={false}>
        <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{description}</DialogDescription></DialogHeader>
        <div className="space-y-4">
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-3 text-sm"><strong>Copy it now.</strong> For your safety Pulse keeps only a scrambled copy, so this is the only time you will see it. If you lose it, make a new one.</div>
          <CopyBlock label={secretLabel} value={secret} />
          {extras?.map((x) => <CopyBlock key={x.label} label={x.label} value={x.value} />)}
        </div>
        <DialogFooter><Button onClick={onClose}>I have copied it</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
