/**
 * Money helpers. Amounts are decimal strings; arithmetic is done in integer
 * pesewas (BigInt) so nothing is ever rounded by floating point.
 */
import type { Money } from "./types"

const toPesewas = (m: Money): bigint => {
  const neg = m.trim().startsWith("-")
  const [whole, frac = ""] = m.trim().replace("-", "").split(".")
  const v = BigInt(whole || "0") * 100n + BigInt((frac + "00").slice(0, 2))
  return neg ? -v : v
}
const fromPesewas = (p: bigint): Money => {
  const neg = p < 0n
  const a = neg ? -p : p
  return `${neg ? "-" : ""}${a / 100n}.${String(a % 100n).padStart(2, "0")}`
}

export const add = (...xs: Money[]) => fromPesewas(xs.reduce((s, x) => s + toPesewas(x), 0n))
export const sub = (a: Money, b: Money) => fromPesewas(toPesewas(a) - toPesewas(b))
export const cmp = (a: Money, b: Money) => {
  const d = toPesewas(a) - toPesewas(b)
  return d === 0n ? 0 : d > 0n ? 1 : -1
}
export const isZero = (a: Money) => toPesewas(a) === 0n
/** a × rate% rounded half-up to the pesewa, once (same rule as the backend). */
export const percentOf = (a: Money, ratePercent: string) => {
  const [w, f = ""] = ratePercent.split(".")
  const rateBp = BigInt(w) * 10000n + BigInt((f + "0000").slice(0, 4)) // rate × 10⁴
  const product = toPesewas(a) * rateBp // pesewas × rate% × 10⁴
  const divisor = 1_000_000n // 100 (percent) × 10⁴
  return fromPesewas(product / divisor + ((product % divisor) * 2n >= divisor ? 1n : 0n))
}

const fmt = new Intl.NumberFormat("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
/** "GHS 1,250.00" (the number is formatted from the string, not parsed to a float first). */
export function formatMoney(m: Money | null | undefined, currency = "GHS"): string {
  if (m == null) return "—"
  const p = toPesewas(m)
  const neg = p < 0n
  const a = neg ? -p : p
  const whole = fmt.format(Number(a / 100n)).split(".")[0]
  return `${neg ? "−" : ""}${currency} ${whole}.${String(a % 100n).padStart(2, "0")}`
}

export const formatDate = (iso: string | null | undefined) =>
  iso ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(new Date(iso)) : "—"
export const formatDateTime = (iso: string | null | undefined) =>
  iso ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)) : "—"

const ONES = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"]
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"]
function under1000(n: number): string {
  const h = Math.floor(n / 100)
  const rest = n % 100
  const parts: string[] = []
  if (h) parts.push(`${ONES[h]} hundred`)
  if (rest) parts.push(`${h ? "and " : ""}${rest < 20 ? ONES[rest] : `${TENS[Math.floor(rest / 10)]}${rest % 10 ? `-${ONES[rest % 10]}` : ""}`}`)
  return parts.join(" ")
}
function intToWords(n: number): string {
  if (n === 0) return "zero"
  const scales = [[1e9, "billion"], [1e6, "million"], [1e3, "thousand"]] as const
  const parts: string[] = []
  let rest = n
  for (const [v, w] of scales) {
    if (rest >= v) {
      parts.push(`${under1000(Math.floor(rest / v))} ${w}`)
      rest %= v
    }
  }
  if (rest) parts.push(rest < 100 && parts.length ? `and ${under1000(rest)}` : under1000(rest))
  return parts.join(" ")
}
/** "One thousand two hundred Ghana cedis and fifty pesewas" (for receipts and vouchers). */
export function amountInWords(m: Money): string {
  const p = toPesewas(m)
  const cedis = Number(p / 100n)
  const pes = Number(p % 100n)
  const words = `${intToWords(cedis)} Ghana cedi${cedis === 1 ? "" : "s"}${pes ? ` and ${intToWords(pes)} pesewa${pes === 1 ? "" : "s"}` : " only"}`
  return words.charAt(0).toUpperCase() + words.slice(1)
}
