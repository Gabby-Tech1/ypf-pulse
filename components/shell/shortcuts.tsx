"use client"

/** Keyboard shortcuts: "g" then a letter jumps to a page, "?" lists them. Ignored while typing in a field. */
import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { Keyboard } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"

export const GO: Record<string, [string, string]> = { h: ["/", "Overview"], a: ["/alerts", "Alerts"], i: ["/incidents", "Incidents"], k: ["/playbooks", "Playbooks"], p: ["/posture", "Posture"], b: ["/summary", "Board summary"], s: ["/services", "Status board"], f: ["/findings", "Findings"], t: ["/todo", "To do"], r: ["/disclosures", "Reports from outside"] }
export const SHORTCUTS: [string, string][] = [
  ["⌘ / Ctrl  K", "Search pages, actions and documents"],
  ["⌘ / Ctrl  J", "Ask GTAI"],
  ["?", "Show the keyboard shortcuts"],
  ...Object.entries(GO).map(([k, [, label]]) => [`g  then  ${k}`, `Go to ${label}`] as [string, string]),
  ["Esc", "Close a drawer or dialog"],
  ["↑ ↓  then  Enter", "Move through search results and open one"],
  ["0–9 and Backspace", "Type your approval PIN"],
]

const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))

export function Shortcuts() {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const armed = useRef<number>(0)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return
      if (e.key === "?") { e.preventDefault(); setOpen((o) => !o); return }
      if (e.key === "g") { armed.current = Date.now(); return }
      const go = GO[e.key]
      if (go && Date.now() - armed.current < 1200) { armed.current = 0; e.preventDefault(); router.push(go[0]) }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [router])
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle className="flex items-center gap-2"><Keyboard className="size-5" /> Keyboard shortcuts</DialogTitle><DialogDescription>Get around faster.</DialogDescription></DialogHeader>
        <ul className="max-h-[60vh] divide-y overflow-y-auto rounded-xl border">{SHORTCUTS.map(([k, v]) => <li key={k} className="flex items-center justify-between gap-4 px-4 py-2 text-sm"><span className="text-muted-foreground">{v}</span><kbd className="rounded-md border bg-muted px-2 py-0.5 font-sans text-xs whitespace-nowrap">{k}</kbd></li>)}</ul>
      </DialogContent>
    </Dialog>
  )
}
