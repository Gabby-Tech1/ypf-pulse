/**
 * Spreadsheet export. CSV with a byte-order mark so Excel opens it with the
 * right characters (₵, é…) and amounts as numbers.
 */
export type Cell = string | number | null | undefined

const esc = (v: Cell) => {
  if (v === null || v === undefined) return ""
  const s = String(v)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(header: string[], rows: Cell[][]): string {
  return [header, ...rows].map((r) => r.map(esc).join(",")).join("\r\n")
}

export function downloadCsv(name: string, header: string[], rows: Cell[][]) {
  const blob = new Blob(["﻿" + toCsv(header, rows)], { type: "text/csv;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = `${name.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-").toLowerCase()}-${new Date().toISOString().slice(0, 10)}.csv`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Preset date ranges used by lists and reports. */
export type RangePreset = "any" | "this_month" | "last_month" | "this_quarter" | "this_year" | "last_year" | "custom"
const iso = (d: Date) => d.toISOString().slice(0, 10)
export function presetRange(p: RangePreset, now = new Date()): { from: string; to: string } | null {
  const y = now.getUTCFullYear()
  const m = now.getUTCMonth()
  switch (p) {
    case "this_month":
      return { from: iso(new Date(Date.UTC(y, m, 1))), to: iso(new Date(Date.UTC(y, m + 1, 0))) }
    case "last_month":
      return { from: iso(new Date(Date.UTC(y, m - 1, 1))), to: iso(new Date(Date.UTC(y, m, 0))) }
    case "this_quarter": {
      const q = Math.floor(m / 3) * 3
      return { from: iso(new Date(Date.UTC(y, q, 1))), to: iso(new Date(Date.UTC(y, q + 3, 0))) }
    }
    case "this_year":
      return { from: `${y}-01-01`, to: `${y}-12-31` }
    case "last_year":
      return { from: `${y - 1}-01-01`, to: `${y - 1}-12-31` }
    default:
      return null
  }
}
export const RANGE_LABELS: Record<RangePreset, string> = {
  any: "Any time",
  this_month: "This month",
  last_month: "Last month",
  this_quarter: "This quarter",
  this_year: "This year",
  last_year: "Last year",
  custom: "Choose dates…",
}
