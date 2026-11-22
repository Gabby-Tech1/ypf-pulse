"use client"

import { CalendarRange } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { RANGE_LABELS, presetRange, type RangePreset } from "@/lib/export"

export interface RangeValue {
  preset: RangePreset
  from: string
  to: string
}
export const anyTime: RangeValue = { preset: "any", from: "", to: "" }
export function rangeOf(preset: RangePreset): RangeValue {
  const r = presetRange(preset)
  return { preset, from: r?.from ?? "", to: r?.to ?? "" }
}

/** A preset picker (this month, last month…) with custom dates. */
export function DateRangePicker({ value, onChange, allowAny = true, label = "Dates" }: { value: RangeValue; onChange: (v: RangeValue) => void; allowAny?: boolean; label?: string }) {
  const presets = (Object.keys(RANGE_LABELS) as RangePreset[]).filter((p) => allowAny || p !== "any")
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Select value={value.preset} onValueChange={(p) => onChange(p === "custom" ? { ...value, preset: "custom" } : rangeOf(p as RangePreset))}>
        <SelectTrigger size="sm" className="h-9 w-auto gap-2 bg-card" aria-label={label}><CalendarRange className="size-3.5 text-muted-foreground" /><SelectValue /></SelectTrigger>
        <SelectContent>{presets.map((p) => <SelectItem key={p} value={p}>{RANGE_LABELS[p]}</SelectItem>)}</SelectContent>
      </Select>
      {value.preset === "custom" && (
        <>
          <Input type="date" aria-label="From" value={value.from} onChange={(e) => onChange({ ...value, from: e.target.value })} className="h-9 w-[150px] bg-card" />
          <span className="text-xs text-muted-foreground">to</span>
          <Input type="date" aria-label="To" value={value.to} onChange={(e) => onChange({ ...value, to: e.target.value })} className="h-9 w-[150px] bg-card" />
        </>
      )}
    </div>
  )
}
