"use client"

/**
 * One table for every list in the platform: search, filter chips, sortable
 * columns, row links, responsive column hiding, loading/empty/error states
 * and a result count. Pages describe columns; the table does the rest.
 */
import { useMemo, useState, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { ArrowDown, ArrowUp, ChevronsUpDown, Download, Search, X } from "lucide-react"
import { EmptyState, ErrorState, LoadingRows } from "@/components/common"
import { DateRangePicker, anyTime, type RangeValue } from "@/components/kit/date-range"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PaginationControls, usePagination } from "@/components/kit/pagination"
import { downloadCsv, type Cell } from "@/lib/export"
import { cn } from "@/lib/utils"

export interface Column<T> {
  id: string
  header: ReactNode
  cell: (row: T) => ReactNode
  /** Value used for sorting; the column is sortable when present. */
  sort?: (row: T) => string | number
  align?: "left" | "right"
  /** Hide below this breakpoint. */
  hideBelow?: "sm" | "md" | "lg" | "xl"
  className?: string
  /** Value in the spreadsheet export; falls back to the sort value. Use false to leave the column out. */
  csv?: ((row: T) => Cell) | false
  /** Column title in the export when the header isn't plain text. */
  csvHeader?: string
}
export interface Filter<T> {
  id: string
  label: string
  options: { value: string; label: string }[]
  get: (row: T) => string
}

const HIDE = { sm: "hidden sm:table-cell", md: "hidden md:table-cell", lg: "hidden lg:table-cell", xl: "hidden xl:table-cell" }

export function DataTable<T>({
  rows,
  columns,
  rowKey,
  rowHref,
  onRowClick,
  search,
  searchPlaceholder = "Search…",
  filters = [],
  loading,
  error,
  empty,
  toolbar,
  initialSort,
  exportName,
  date,
}: {
  rows: T[] | undefined
  columns: Column<T>[]
  rowKey: (row: T) => string
  rowHref?: (row: T) => string
  /** Clicking (or pressing Enter on) a row; takes precedence over rowHref. Used to open the detail drawer. */
  onRowClick?: (row: T) => void
  /** Text to search in for each row. */
  search?: (row: T) => string
  searchPlaceholder?: string
  filters?: Filter<T>[]
  loading?: boolean
  error?: unknown
  empty?: { title: string; description?: string; action?: ReactNode }
  toolbar?: ReactNode
  initialSort?: { id: string; dir: "asc" | "desc" }
  /** Shows "Export" (to Excel/CSV) with this file name. */
  exportName?: string
  /** Adds a date filter (this month, last month, custom…) on this date. */
  date?: { get: (row: T) => string | null | undefined; label?: string }
}) {
  const router = useRouter()
  const [q, setQ] = useState("")
  const [active, setActive] = useState<Record<string, string>>({})
  const [sort, setSort] = useState(initialSort)
  const [range, setRange] = useState<RangeValue>(anyTime)

  const visible = useMemo(() => {
    let out = rows ?? []
    if (q && search) {
      const needle = q.toLowerCase()
      out = out.filter((r) => search(r).toLowerCase().includes(needle))
    }
    for (const f of filters) if (active[f.id]) out = out.filter((r) => f.get(r) === active[f.id])
    if (date && range.preset !== "any") {
      out = out.filter((r) => {
        const v = (date.get(r) ?? "").slice(0, 10)
        return !!v && (!range.from || v >= range.from) && (!range.to || v <= range.to)
      })
    }
    const col = sort && columns.find((c) => c.id === sort.id)
    if (col?.sort) {
      const s = col.sort
      out = [...out].sort((a, b) => {
        const x = s(a)
        const y = s(b)
        const c = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y))
        return sort!.dir === "asc" ? c : -c
      })
    }
    return out
  }, [rows, q, search, filters, active, sort, columns, date, range])
  const pagination = usePagination(visible, visible)

  const exportable = columns.filter((c) => c.csv !== false && (c.csv || c.sort))
  const doExport = () => {
    const header = exportable.map((c) => c.csvHeader ?? (typeof c.header === "string" ? c.header : c.id))
    const body = visible.map((r) => exportable.map((c) => (c.csv ? c.csv(r) : c.sort!(r))))
    downloadCsv(exportName ?? "export", header, body)
  }
  const hasControls = !!search || filters.length > 0 || !!toolbar || !!exportName || !!date
  const filtered = q || Object.values(active).some(Boolean) || range.preset !== "any"

  return (
    <div className="space-y-3">
      {hasControls && (
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
          {search && (
            <div className="relative lg:w-72">
              <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={searchPlaceholder} className="h-9 bg-card pl-9" aria-label="Search" />
            </div>
          )}
          <div className="flex flex-1 flex-wrap items-center gap-1.5">
            {filters.map((f) => (
              <div key={f.id} className="flex flex-wrap items-center gap-1 rounded-lg border bg-card p-0.5" role="group" aria-label={f.label}>
                {[{ value: "", label: "All" }, ...f.options].map((o) => (
                  <button
                    key={o.value}
                    onClick={() => setActive((s) => ({ ...s, [f.id]: o.value }))}
                    className={cn("rounded-md px-2.5 py-1 text-xs font-medium transition-colors", (active[f.id] ?? "") === o.value ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            ))}
            {date && <DateRangePicker value={range} onChange={setRange} label={date.label} />}
            {filtered && (
              <button onClick={() => { setQ(""); setActive({}); setRange(anyTime) }} className="flex items-center gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"><X className="size-3" /> Clear</button>
            )}
          </div>
          {toolbar}
          {exportName && <Button size="sm" variant="outline" className="h-9" onClick={doExport} disabled={!visible.length}><Download /> Export</Button>}
        </div>
      )}

      {error ? (
        <ErrorState error={error} />
      ) : loading || !rows ? (
        <LoadingRows />
      ) : visible.length === 0 ? (
        <EmptyState title={filtered ? "Nothing matches" : (empty?.title ?? "Nothing here yet")} description={filtered ? "Try a different search or filter." : empty?.description} action={filtered ? undefined : empty?.action} />
      ) : (
        <div className="surface overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/40">
                  {columns.map((c) => {
                    const sorted = sort?.id === c.id
                    return (
                      <th key={c.id} scope="col" className={cn("h-10 px-4 text-xs font-medium whitespace-nowrap text-muted-foreground first:pl-5 last:pr-5", c.align === "right" ? "text-right" : "text-left", c.hideBelow && HIDE[c.hideBelow], c.className)}>
                        {c.sort ? (
                          <button
                            onClick={() => setSort((s) => (s?.id === c.id ? { id: c.id, dir: s.dir === "asc" ? "desc" : "asc" } : { id: c.id, dir: "desc" }))}
                            className={cn("inline-flex items-center gap-1 hover:text-foreground", sorted && "text-foreground")}
                          >
                            {c.header}
                            {sorted ? (sort!.dir === "asc" ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />) : <ChevronsUpDown className="size-3 opacity-40" />}
                          </button>
                        ) : (
                          c.header
                        )}
                      </th>
                    )
                  })}
                </tr>
              </thead>
              <tbody>
                {pagination.pageRows.map((r) => {
                  const href = rowHref?.(r)
                  const activate = onRowClick ? () => onRowClick(r) : href ? () => router.push(href) : undefined
                  return (
                    <tr
                      key={rowKey(r)}
                      tabIndex={activate ? 0 : undefined}
                      onClick={activate ? (e) => { if (!(e.target as HTMLElement).closest("a,button,input,[role=checkbox]")) activate() } : undefined}
                      onKeyDown={activate ? (e) => { if (e.key === "Enter" && e.target === e.currentTarget) activate() } : undefined}
                      className={cn("border-b transition-colors last:border-0 outline-none focus-visible:bg-accent/50", activate && "cursor-pointer hover:bg-muted/40")}
                    >
                      {columns.map((c) => (
                        <td key={c.id} className={cn("px-4 py-3 align-middle first:pl-5 last:pr-5", c.align === "right" && "text-right", c.hideBelow && HIDE[c.hideBelow], c.className)}>
                          {c.cell(r)}
                        </td>
                      ))}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-muted/20 px-5 py-2 text-xs text-muted-foreground">
            <span>{visible.length} {visible.length === 1 ? "item" : "items"}{filtered && rows ? ` of ${rows.length}` : ""}</span>
            <PaginationControls page={pagination.page} pageCount={pagination.pageCount} onPageChange={pagination.setPage} />
          </div>
        </div>
      )}
    </div>
  )
}
