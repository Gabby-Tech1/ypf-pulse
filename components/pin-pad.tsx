"use client"

/**
 * Phone-style PIN entry: a handset frame with PIN dots and a numeric
 * keypad. Works with taps, a physical keyboard (digits, Backspace, Enter)
 * and screen readers. Digits are never shown, only filled dots.
 */
import { useCallback, useEffect, useState, type ReactNode } from "react"
import { Delete, Fingerprint, Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"] as const
const LETTERS: Record<string, string> = { "2": "ABC", "3": "DEF", "4": "GHI", "5": "JKL", "6": "MNO", "7": "PQRS", "8": "TUV", "9": "WXYZ" }

export function PinPad({
  length,
  value,
  onChange,
  onComplete,
  error,
  busy,
  success,
  icon,
  title,
  subtitle,
  above,
  footer,
}: {
  length: number
  value: string
  onChange: (v: string) => void
  onComplete?: (v: string) => void
  error?: string | null
  busy?: boolean
  success?: boolean
  icon?: ReactNode
  title: string
  subtitle?: ReactNode
  above?: ReactNode
  footer?: ReactNode
}) {
  const [pressed, setPressed] = useState<string | null>(null)
  const [shake, setShake] = useState(0)

  useEffect(() => {
    if (error) setShake((n) => n + 1)
  }, [error])

  const press = useCallback(
    (k: string) => {
      if (busy || success) return
      setPressed(k)
      setTimeout(() => setPressed(null), 120)
      if (k === "del") return onChange(value.slice(0, -1))
      if (!/^\d$/.test(k) || value.length >= length) return
      const next = value + k
      onChange(next)
      if (next.length === length) setTimeout(() => onComplete?.(next), 120)
    },
    [busy, success, value, length, onChange, onComplete],
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key)
      else if (e.key === "Backspace") press("del")
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [press])

  return (
    <div className="mx-auto w-full max-w-[320px]">
      {/* Handset */}
      <div className="relative rounded-[2.6rem] bg-gradient-to-b from-zinc-800 to-zinc-950 p-[10px] shadow-[0_30px_60px_-20px_rgba(43,15,69,0.55),inset_0_0_0_1px_rgba(255,255,255,0.08)]">
        <div className="absolute top-24 -left-[3px] h-10 w-[3px] rounded-l bg-zinc-700" />
        <div className="absolute top-40 -left-[3px] h-14 w-[3px] rounded-l bg-zinc-700" />
        <div className="absolute top-32 -right-[3px] h-16 w-[3px] rounded-r bg-zinc-700" />
        <div className="relative overflow-hidden rounded-[2rem] bg-[radial-gradient(120%_70%_at_50%_0%,#5b2596_0%,#2a0f45_55%,#160825_100%)] px-5 pt-3 pb-5 text-white">
          {/* status bar + island */}
          <div className="flex items-center justify-between px-2 text-[10px] font-semibold text-white/80">
            <span>{new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" }).format(new Date())}</span>
            <span className="h-5 w-20 rounded-full bg-black" />
            <span className="flex items-center gap-1"><span className="flex h-2 items-end gap-[1.5px]">{[3, 5, 7, 9].map((h) => <span key={h} className="w-[2px] rounded-sm bg-white/80" style={{ height: h }} />)}</span>5G</span>
          </div>

          <div className="mt-5 flex flex-col items-center text-center">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/15 backdrop-blur">{icon ?? <Fingerprint className="size-6 text-[#FFA552]" />}</span>
            <p className="mt-3 text-[15px] font-semibold">{title}</p>
            {subtitle && <div className="mt-1 text-xs text-white/65">{subtitle}</div>}
            {above && <div className="mt-3 w-full">{above}</div>}
          </div>

          {/* PIN dots */}
          <div key={shake} className={cn("mt-5 flex justify-center gap-3", error && "animate-[shake_0.35s_ease-in-out]")} role="status" aria-live="polite" aria-label={`${value.length} of ${length} digits entered`}>
            {Array.from({ length }, (_, i) => (
              <span
                key={i}
                className={cn(
                  "size-3.5 rounded-full border-2 transition-all duration-150",
                  i < value.length ? "scale-110 border-white bg-white shadow-[0_0_12px_rgba(255,255,255,0.6)]" : "border-white/40",
                  success && "border-emerald-300 bg-emerald-300",
                  error && "border-red-300",
                )}
              />
            ))}
          </div>
          <div className="mt-2 h-5 text-center text-xs">
            {busy ? <Loader2 className="mx-auto size-4 animate-spin text-white/70" /> : error ? <span className="text-red-300">{error}</span> : success ? <span className="text-emerald-300">Confirmed</span> : null}
          </div>

          {/* Keypad */}
          <div className="mt-2 grid grid-cols-3 gap-x-5 gap-y-3 px-2">
            {KEYS.map((k, i) =>
              k === "" ? (
                <span key={i} />
              ) : (
                <button
                  key={i}
                  type="button"
                  onClick={() => press(k)}
                  disabled={busy || success}
                  aria-label={k === "del" ? "Delete" : k}
                  className={cn(
                    "mx-auto flex size-[60px] flex-col items-center justify-center rounded-full transition-all duration-100 select-none disabled:opacity-60",
                    k === "del" ? "text-white/80 hover:bg-white/5" : "bg-white/12 ring-1 ring-white/10 backdrop-blur hover:bg-white/20",
                    pressed === k && "scale-90 bg-white/35",
                  )}
                >
                  {k === "del" ? <Delete className="size-6" /> : (
                    <>
                      <span className="text-2xl leading-none font-light">{k}</span>
                      <span className="mt-0.5 h-2.5 text-[8px] font-semibold tracking-[0.2em] text-white/55">{LETTERS[k] ?? ""}</span>
                    </>
                  )}
                </button>
              ),
            )}
          </div>
          <div className="mx-auto mt-4 h-1 w-28 rounded-full bg-white/40" />
        </div>
      </div>
      {footer && <div className="mt-4 text-center text-sm">{footer}</div>}
    </div>
  )
}
