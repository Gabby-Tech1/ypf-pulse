"use client"

/**
 * Bottom-right dock on every page, the same as YPF Finance:
 *   GTAI  the Pulse assistant (⌘J): what's down, credits, findings, on-call,
 *         expiries, releases and blocks. It explains; it never changes anything.
 *   +     quick actions.
 */
import { ClockDockItem, ClockSheet } from "@/components/clock/clock-button"
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { ArrowUp, Plus, RotateCcw, Sparkles } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet"
import { pulse } from "@/lib/data"
import { P } from "@/lib/permissions"
import { PULSE, visible } from "@/lib/platform/modules"
import { useSession } from "@/lib/session"
import { cn } from "@/lib/utils"

type Answer = Awaited<ReturnType<typeof pulse.askGtai>>
interface Msg { id: number; role: "user" | "gtai"; text: string; answer?: Answer; shown?: number }

export function GtaiMark({ className, animated = true }: { className?: string; animated?: boolean }) {
  return (
    <span className={cn("relative flex shrink-0 items-center justify-center overflow-hidden rounded-full text-white", animated && "gtai-glow", className)}>
      <span className={cn("absolute inset-[-25%] bg-[conic-gradient(from_0deg,#4C1F78,#8b3fd1,#FF7F0B,#c36bff,#4C1F78)]", animated && "gtai-ring")} />
      <span className="absolute inset-[2px] rounded-full bg-[radial-gradient(circle_at_30%_25%,#8a49d4,#3b1561_70%)]" />
      <Sparkles className={cn("relative size-[45%]", animated && "gtai-twinkle")} />
    </span>
  )
}

function Rich({ text }: { text: string }) {
  const inline = (s: string) => s.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith("**") && p.endsWith("**") ? <strong key={i} className="font-semibold">{p.slice(2, -2)}</strong> : <Fragment key={i}>{p}</Fragment>))
  return <div className="space-y-2">{text.split("\n").filter((l) => l.trim()).map((l, i) => <p key={i}>{inline(l)}</p>)}</div>
}

const STORE = "ypf-pulse.gtai.chat"

function GtaiPanel({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { me, can } = useSession()
  const router = useRouter()
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [input, setInput] = useState("")
  const [thinking, setThinking] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)
  const starters = [
    "What's down right now?", "How's the SMS credit?", "What are my findings?", "Who's on call?", "What expires soon?",
    ...(can(P.BLOCKS_LIFT) ? ["What's blocked right now?"] : []),
  ]
  useEffect(() => { try { const raw = window.sessionStorage.getItem(STORE); if (raw) setMsgs((JSON.parse(raw) as Msg[]).map((m) => ({ ...m, shown: undefined }))) } catch { /* ignore */ } }, [])
  useEffect(() => { try { window.sessionStorage.setItem(STORE, JSON.stringify(msgs.slice(-40))) } catch { /* ignore */ } endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }) }, [msgs, thinking])
  const streaming = msgs.find((m) => m.shown !== undefined && m.shown < m.text.length)
  useEffect(() => {
    if (!streaming) return
    const t = setTimeout(() => setMsgs((ms) => ms.map((m) => (m.id === streaming.id ? { ...m, shown: Math.min(m.text.length, (m.shown ?? 0) + 6) } : m))), 16)
    return () => clearTimeout(t)
  }, [streaming])

  async function send(text: string) {
    const q = text.trim()
    if (!q || thinking) return
    setInput("")
    setMsgs((ms) => [...ms, { id: Date.now(), role: "user", text: q }])
    setThinking(true)
    try {
      const [answer] = await Promise.all([pulse.askGtai(q), new Promise((r) => setTimeout(r, 400))])
      setMsgs((ms) => [...ms, { id: Date.now() + 1, role: "gtai", text: answer.text, answer, shown: 0 }])
    } catch (e) {
      const off = e instanceof Error && /AI|switched off|usage limit/i.test(e.message)
      setMsgs((ms) => [...ms, { id: Date.now() + 1, role: "gtai", text: off ? `${(e as Error).message} The rest of Pulse works as normal.` : "Sorry, I couldn't get that just now. Please try again." }])
    } finally {
      setThinking(false)
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-[460px]">
        <div className="flex items-center gap-3 border-b px-5 py-4 pr-14">
          <GtaiMark className="size-9" animated={thinking || !!streaming} />
          <div className="min-w-0 flex-1"><SheetTitle className="text-base font-semibold">GTAI</SheetTitle><SheetDescription className="text-xs text-muted-foreground">Gabitech AI · your Pulse assistant</SheetDescription></div>
          {msgs.length > 0 && <Button variant="ghost" size="icon" className="size-8" aria-label="New chat" onClick={() => setMsgs([])}><RotateCcw className="size-4" /></Button>}
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-5">
          {msgs.length === 0 ? (
            <div className="flex h-full flex-col justify-end gap-5">
              <div className="space-y-2">
                <GtaiMark className="orb-float size-14" />
                <h3 className="pt-2 text-xl font-semibold tracking-tight">Hi {me?.fullName.split(" ")[0]}, how can I help?</h3>
                <p className="text-sm text-muted-foreground">Ask what's down, how the SMS credit is doing, what's on your plate or who's on call. I only see what you can see, and I never change anything.</p>
              </div>
              <div className="flex flex-wrap gap-2">{starters.map((s, i) => <button key={s} onClick={() => send(s)} style={{ animationDelay: `${150 + i * 60}ms` }} className="msg-in rounded-full border bg-card px-3 py-1.5 text-left text-sm transition-colors hover:border-primary/40 hover:bg-accent">{s}</button>)}</div>
            </div>
          ) : (
            <div className="space-y-5">
              {msgs.map((m) => m.role === "user" ? (
                <div key={m.id} className="msg-in flex justify-end"><div className="max-w-[85%] rounded-2xl rounded-br-md bg-primary px-3.5 py-2 text-sm text-primary-foreground">{m.text}</div></div>
              ) : (
                <div key={m.id} className="msg-in flex gap-2.5">
                  <GtaiMark className="mt-0.5 size-7 shrink-0" animated={m.shown !== undefined && m.shown < m.text.length} />
                  <div className="min-w-0 flex-1 space-y-3 text-sm">
                    <Rich text={m.shown !== undefined ? m.text.slice(0, m.shown) : m.text} />
                    {(m.shown === undefined || m.shown >= m.text.length) && m.answer && (
                      <>
                        {m.answer.rows && <div className="overflow-hidden rounded-xl border">{m.answer.rows.map(([k, v], i) => <div key={i} className="flex items-baseline justify-between gap-3 border-b px-3 py-2 text-[13px] last:border-0"><span className="min-w-0 text-muted-foreground">{k}</span><span className="shrink-0 font-medium tabular-nums">{v}</span></div>)}</div>}
                        {m.answer.links && <div className="flex flex-wrap gap-1.5">{m.answer.links.map((l) => <button key={l.href} onClick={() => { onOpenChange(false); router.push(l.href) }} className="rounded-lg bg-accent px-2.5 py-1 text-xs font-medium text-accent-foreground transition-colors hover:bg-primary hover:text-primary-foreground">{l.label} →</button>)}</div>}
                        {m.answer.followUps && m.id === msgs[msgs.length - 1].id && <div className="flex flex-wrap gap-1.5 pt-1">{m.answer.followUps.map((f) => <button key={f} onClick={() => send(f)} className="rounded-full border px-2.5 py-1 text-xs text-muted-foreground hover:border-primary/40 hover:text-foreground">{f}</button>)}</div>}
                      </>
                    )}
                  </div>
                </div>
              ))}
              {thinking && <div className="flex items-center gap-2.5"><GtaiMark className="size-7" /><span className="flex gap-1">{[0, 1, 2].map((i) => <span key={i} className="size-1.5 animate-bounce rounded-full bg-muted-foreground/60" style={{ animationDelay: `${i * 120}ms` }} />)}</span></div>}
              <div ref={endRef} />
            </div>
          )}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); void send(input) }} className="border-t p-4">
          <div className="flex items-end gap-2 rounded-2xl border bg-card p-1.5 pl-3.5 shadow-xs focus-within:border-ring/50 focus-within:ring-2 focus-within:ring-ring/15">
            <textarea value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(input) } }} rows={1} placeholder="Ask GTAI about pay, leave, policies…" aria-label="Message GTAI" className="max-h-32 min-h-9 flex-1 resize-none bg-transparent py-2 text-sm outline-none placeholder:text-muted-foreground" />
            <Button type="submit" size="icon" className="rounded-xl" disabled={!input.trim() || thinking} aria-label="Send"><ArrowUp /></Button>
          </div>
          <p className="mt-2 text-center text-[11px] text-muted-foreground">GTAI can make mistakes. Check important figures before acting.</p>
        </form>
      </SheetContent>
    </Sheet>
  )
}

export function FloatingDock() {
  const pathname = usePathname()
  const { can, me } = useSession()
  const gtaiAllowed = can(P.HEALTH_READ)
  const [menu, setMenu] = useState(false)
  const [clockOpen, setClockOpen] = useState(false)
  const [gtai, setGtai] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const gtaiRef = useRef(gtaiAllowed)
  gtaiRef.current = gtaiAllowed
  const actions = PULSE.actions.filter((a) => visible(a, can, me?.roles ?? []))
  useEffect(() => setMenu(false), [pathname])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(false)
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j" && gtaiRef.current) { e.preventDefault(); setGtai((o) => !o) }
    }
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setMenu(false) }
    window.addEventListener("keydown", onKey)
    window.addEventListener("mousedown", onDown)
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("mousedown", onDown) }
  }, [])
  return (
    <>
      <div ref={ref} className="no-print pointer-events-none fixed right-4 bottom-4 z-40 flex flex-col items-end gap-3 sm:right-6 sm:bottom-6">
        <div className={cn("flex origin-bottom-right flex-col items-end gap-2 transition-all duration-200", menu ? "pointer-events-auto scale-100 opacity-100" : "pointer-events-none translate-y-2 scale-95 opacity-0")} role="menu" aria-hidden={!menu}>
          {actions.map((a, i) => (
            <Link key={a.id} href={a.href} role="menuitem" tabIndex={menu ? 0 : -1} style={{ transitionDelay: menu ? `${(actions.length - i) * 25}ms` : "0ms" }} className="group flex items-center gap-3 rounded-full border bg-card py-1.5 pr-1.5 pl-4 shadow-lg transition-all hover:border-primary/40 hover:shadow-xl">
              <span className="text-right"><span className="block text-sm font-medium">{a.label}</span><span className="block text-[11px] text-muted-foreground">{a.description}</span></span>
              <span className="flex size-9 items-center justify-center rounded-full bg-accent text-accent-foreground transition-colors group-hover:bg-primary group-hover:text-primary-foreground"><a.icon className="size-4" /></span>
            </Link>
          ))}
          {/* Only staff clock in: not UMS-only board members or the UMS super admin. */}
          {me?.roles.some((r) => r.startsWith("pulse.")) && <ClockDockItem menu={menu} delay={0} onOpen={() => { setMenu(false); setClockOpen(true) }} />}
        </div>
        <div className="dock-in pointer-events-auto flex items-center gap-3">
          {gtaiAllowed && <button onClick={() => { setMenu(false); setGtai(true) }} className="group flex items-center gap-0 rounded-full border bg-card/90 py-1.5 pr-1.5 pl-1.5 shadow-lg backdrop-blur transition-all hover:gap-2 hover:pr-4 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-xl focus-visible:gap-2 focus-visible:pr-4" aria-label="Ask GTAI (Ctrl/⌘ J)">
            <GtaiMark className="size-9" />
            <span className="shimmer-text max-w-0 overflow-hidden whitespace-nowrap text-sm font-semibold text-foreground opacity-0 transition-[max-width,opacity] duration-200 group-hover:max-w-24 group-hover:opacity-100 group-focus-visible:max-w-24 group-focus-visible:opacity-100">Ask GTAI</span>
          </button>}
          {<button onClick={() => setMenu((m) => !m)} aria-label={menu ? "Close quick actions" : "Quick actions"} aria-expanded={menu} className={cn("flex size-14 items-center justify-center rounded-full bg-gradient-to-br from-[#6a2fa8] to-primary text-primary-foreground shadow-xl shadow-primary/30 transition-all hover:-translate-y-0.5 hover:shadow-2xl active:scale-95", !menu && "fab-pulse")}>
            <Plus className={cn("size-6 transition-transform duration-300 ease-out", menu && "rotate-[135deg]")} />
          </button>}
        </div>
      </div>
      <ClockSheet open={clockOpen} onOpenChange={setClockOpen} />
      <GtaiPanel open={gtai} onOpenChange={setGtai} />
    </>
  )
}
