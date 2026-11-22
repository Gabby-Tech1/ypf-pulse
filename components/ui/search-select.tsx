"use client"

/**
 * A select you can search: click it, type to filter, pick with the mouse or
 * the arrow keys and Enter. With `allowCustom`, whatever you typed can be used
 * as the value too (for things like an IP address that isn't in the list).
 */
import { useMemo, useState, type ReactNode } from "react"
import { Command } from "cmdk"
import { Check, ChevronsUpDown, Plus, Search } from "lucide-react"
import * as PopoverPrimitive from "@radix-ui/react-popover"
import { cn } from "@/lib/utils"

export interface SearchOption {
  value: string
  label: string
  /** A second line under the label (an email, a title, a reason). */
  hint?: string
  /** Options with the same group are listed under that heading. */
  group?: string
  /** Extra words that should match the search (e.g. a team name). */
  keywords?: string[]
  icon?: ReactNode
}

export function SearchSelect({ id, options, value, onChange, placeholder = "Choose…", searchPlaceholder = "Search…", empty = "Nothing matches.", allowCustom, customLabel = (q) => `Use “${q}”`, className, disabled }: {
  id?: string
  options: SearchOption[]
  value: string
  onChange: (value: string, option: SearchOption | null) => void
  placeholder?: string
  searchPlaceholder?: string
  empty?: string
  allowCustom?: boolean
  customLabel?: (query: string) => string
  className?: string
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const selected = options.find((o) => o.value === value) ?? null
  const groups = useMemo(() => {
    const m = new Map<string, SearchOption[]>()
    for (const o of options) m.set(o.group ?? "", [...(m.get(o.group ?? "") ?? []), o])
    return [...m.entries()]
  }, [options])
  const q = query.trim()
  const exact = options.some((o) => o.value.toLowerCase() === q.toLowerCase() || o.label.toLowerCase() === q.toLowerCase())
  const pick = (v: string, o: SearchOption | null) => { onChange(v, o); setOpen(false); setQuery("") }
  return (
    <PopoverPrimitive.Root open={open} onOpenChange={(o) => { setOpen(o); if (!o) setQuery("") }}>
      <PopoverPrimitive.Trigger asChild>
        <button id={id} type="button" role="combobox" aria-expanded={open} disabled={disabled}
          className={cn("flex h-9 w-full min-w-0 items-center gap-2 rounded-md border bg-transparent px-3 text-left text-sm shadow-xs outline-none transition focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50", className)}>
          {selected?.icon}
          <span className={cn("min-w-0 flex-1 truncate", !value && "text-muted-foreground")}>{selected ? selected.label : value || placeholder}</span>
          <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
        </button>
      </PopoverPrimitive.Trigger>
      {/* Not portalled: inside a dialog, focus must stay within the dialog for the search box to take typing. */}
      <PopoverPrimitive.Content align="start" sideOffset={4} collisionPadding={8} onOpenAutoFocus={(e) => e.preventDefault()}
        className="z-50 w-[var(--radix-popover-trigger-width)] min-w-72 overflow-hidden rounded-md border bg-popover p-0 text-popover-foreground shadow-lg outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95">
        <Command loop filter={(v, search, keywords) => { const hay = `${v} ${(keywords ?? []).join(" ")}`.toLowerCase(); return search.toLowerCase().split(/\s+/).every((w) => hay.includes(w)) ? 1 : 0 }}>
          <div className="flex items-center gap-2 border-b px-3">
            <Search className="size-4 text-muted-foreground" />
            <Command.Input autoFocus value={query} onValueChange={setQuery} placeholder={searchPlaceholder} className="h-10 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
          </div>
          <Command.List className="max-h-72 overflow-y-auto p-1">
            {!(allowCustom && q) && <Command.Empty className="px-3 py-6 text-center text-sm text-muted-foreground">{empty}</Command.Empty>}
            {groups.map(([g, list]) => (
              <Command.Group key={g || "all"} heading={g || undefined} className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground">
                {list.map((o) => (
                  <Command.Item key={o.value} value={`${o.label} ${o.value}`} keywords={[o.hint ?? "", ...(o.keywords ?? [])]} onSelect={() => pick(o.value, o)}
                    className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm aria-selected:bg-accent aria-selected:text-accent-foreground">
                    {o.icon}
                    <span className="min-w-0 flex-1"><span className="block truncate">{o.label}</span>{o.hint && <span className="block truncate text-xs text-muted-foreground">{o.hint}</span>}</span>
                    <Check className={cn("size-4 shrink-0", o.value === value ? "opacity-100" : "opacity-0")} />
                  </Command.Item>
                ))}
              </Command.Group>
            ))}
            {allowCustom && q && !exact && (
              <Command.Item value={`__custom ${q}`} forceMount onSelect={() => pick(q, null)} className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm aria-selected:bg-accent aria-selected:text-accent-foreground">
                <Plus className="size-4 text-muted-foreground" /><span className="truncate">{customLabel(q)}</span>
              </Command.Item>
            )}
          </Command.List>
        </Command>
      </PopoverPrimitive.Content>
    </PopoverPrimitive.Root>
  )
}
