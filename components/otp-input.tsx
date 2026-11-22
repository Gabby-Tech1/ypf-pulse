"use client"

/**
 * Six-box one-time code input: type, paste a whole code, arrow keys and
 * backspace move between boxes, and `onComplete` fires when all six are in.
 * One real input per box so phones show the numeric keypad and
 * `autocomplete="one-time-code"` can fill it from an SMS or password manager.
 */
import { useEffect, useRef } from "react"
import { cn } from "@/lib/utils"

export function OtpInput({ value, onChange, onComplete, length = 6, invalid, disabled, autoFocus = true }: { value: string; onChange: (v: string) => void; onComplete?: (v: string) => void; length?: number; invalid?: boolean; disabled?: boolean; autoFocus?: boolean }) {
  const refs = useRef<(HTMLInputElement | null)[]>([])
  const digits = Array.from({ length }, (_, i) => value[i] ?? "")

  useEffect(() => {
    if (autoFocus) refs.current[Math.min(value.length, length - 1)]?.focus()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoFocus])
  useEffect(() => {
    if (invalid) refs.current[0]?.focus()
  }, [invalid])

  const set = (next: string) => {
    const clean = next.replace(/\D/g, "").slice(0, length)
    onChange(clean)
    if (clean.length === length) onComplete?.(clean)
    return clean
  }

  return (
    <div className={cn("flex justify-between gap-2 sm:gap-3", invalid && "animate-[shake_0.35s_ease-in-out]")} role="group" aria-label="One-time code">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => { refs.current[i] = el }}
          value={d}
          disabled={disabled}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          aria-label={`Digit ${i + 1}`}
          maxLength={length}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => {
            const typed = e.target.value.replace(/\D/g, "")
            if (!typed) return
            // Paste or autofill of several digits fills from this box onwards.
            const next = (value.slice(0, i) + typed + value.slice(i + typed.length)).slice(0, length)
            const clean = set(next)
            refs.current[Math.min(i + typed.length, length - 1)]?.focus()
            if (clean.length === length) refs.current[length - 1]?.blur()
          }}
          onKeyDown={(e) => {
            if (e.key === "Backspace") {
              e.preventDefault()
              if (value[i]) set(value.slice(0, i) + value.slice(i + 1))
              else if (i > 0) {
                set(value.slice(0, i - 1) + value.slice(i))
                refs.current[i - 1]?.focus()
              }
            } else if (e.key === "ArrowLeft" && i > 0) refs.current[i - 1]?.focus()
            else if (e.key === "ArrowRight" && i < length - 1) refs.current[i + 1]?.focus()
          }}
          onPaste={(e) => {
            e.preventDefault()
            const pasted = e.clipboardData.getData("text").replace(/\D/g, "")
            if (!pasted) return
            const clean = set(pasted)
            refs.current[Math.min(clean.length, length - 1)]?.focus()
          }}
          className={cn(
            "aspect-square w-full max-w-14 rounded-xl border bg-card text-center font-mono text-2xl font-semibold shadow-xs outline-none transition-all",
            "focus:border-primary focus:ring-4 focus:ring-primary/15",
            d && "border-primary/40 bg-accent/40",
            invalid && "border-destructive bg-destructive/5 focus:ring-destructive/15",
            disabled && "opacity-50",
          )}
        />
      ))}
    </div>
  )
}
