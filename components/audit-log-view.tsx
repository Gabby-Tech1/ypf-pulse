"use client"

/**
 * The audit log, a page at a time: search, a date range (both days included)
 * and 20 entries per page. The same file is in Finance, People, Studio and
 * Pulse; each app passes how to load a page (from its API, or `pageLocally`
 * over a list it already has).
 */
import { useEffect, useState, type ReactNode } from "react"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { Bot, ChevronLeft, ChevronRight, Download, History, Search, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ErrorState, LoadingRows } from "@/components/common"
import { downloadCsv } from "@/lib/export"
import type { AuditEvent } from "@/lib/types"
import { PersonName } from "@/components/person-avatar"

export const AUDIT_PAGE_SIZE = 20

export interface AuditQuery {
  page: number
  pageSize: number
  /** YYYY-MM-DD, included. */
  from?: string
  /** YYYY-MM-DD, included. */
  to?: string
  q?: string
}
export interface AuditPageResult {
  events: AuditEvent[]
  total: number
  /** False when the hash chain is broken. */
  intact?: boolean
}

const dayOf = (iso: string) => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

/** Filters and pages a list already in memory, newest first, the same way the server does. */
export function pageLocally(all: AuditEvent[], p: AuditQuery, text: (e: AuditEvent) => string): AuditPageResult {
  const q = p.q?.trim().toLowerCase()
  const rows = all
    .filter((e) => (!p.from || dayOf(e.at) >= p.from) && (!p.to || dayOf(e.at) <= p.to) && (!q || text(e).toLowerCase().includes(q)))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
  return { events: rows.slice((p.page - 1) * p.pageSize, p.page * p.pageSize), total: rows.length }
}

export function AuditLogView({
  queryKey,
  load,
  nameOf,
  label = (a) => a.replace(/[._]/g, " "),
  csvName,
  filters,
  emptyText = "Nothing recorded yet.",
  onIntact,
}: {
  /** Anything else the result depends on (for example extra filters). */
  queryKey: unknown[]
  load: (p: AuditQuery) => Promise<AuditPageResult>
  nameOf: (actor: string) => string
  label?: (action: string) => string
  /** Offer a CSV of everything that matches (up to 500 entries). */
  csvName?: string
  /** Extra filters shown beside the dates. Reset the page with `resetKey` in queryKey. */
  filters?: ReactNode
  emptyText?: string
  onIntact?: (intact: boolean) => void
}) {
  const [search, setSearch] = useState("")
  const [q, setQ] = useState("")
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const [page, setPage] = useState(1)

  useEffect(() => {
    const t = setTimeout(() => setQ(search.trim()), 350)
    return () => clearTimeout(t)
  }, [search])

  const extra = JSON.stringify(queryKey)
  // Any change to what's shown starts again at page 1.
  useEffect(() => setPage(1), [q, from, to, extra])

  const badRange = Boolean(from && to && from > to)
  const params = { from: from || undefined, to: to || undefined, q: q || undefined }
  const res = useQuery({
    queryKey: ["audit-page", ...queryKey, page, params],
    queryFn: () => load({ page, pageSize: AUDIT_PAGE_SIZE, ...params }),
    placeholderData: keepPreviousData,
    enabled: !badRange,
  })
  useEffect(() => {
    if (res.data?.intact !== undefined) onIntact?.(res.data.intact)
  }, [res.data?.intact, onIntact])

  const total = res.data?.total ?? 0
  const pages = Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE))
  const first = total === 0 ? 0 : (page - 1) * AUDIT_PAGE_SIZE + 1
  const last = Math.min(page * AUDIT_PAGE_SIZE, total)
  const filtered = Boolean(from || to || q)
  const today = dayOf(new Date().toISOString())

  const exportCsv = async () => {
    const all = await load({ page: 1, pageSize: 500, ...params })
    downloadCsv(csvName!, ["When", "Who", "Action", "Target", "Detail", "Reason", "Hash"], all.events.map((e) => [e.at, nameOf(e.actor), label(e.action), e.target, e.detail ?? "", e.reason ?? "", e.hash]))
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
        <div className="min-w-0 sm:w-64">
          <Label htmlFor="audit-q" className="text-xs text-muted-foreground">Search</Label>
          <div className="relative mt-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input id="audit-q" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Who, action, what or why" className="h-9 bg-card pl-9" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:flex">
          <div>
            <Label htmlFor="audit-from" className="text-xs text-muted-foreground">From</Label>
            <Input id="audit-from" type="date" value={from} max={to || today} onChange={(e) => setFrom(e.target.value)} className="mt-1 h-9 bg-card sm:w-40" />
          </div>
          <div>
            <Label htmlFor="audit-to" className="text-xs text-muted-foreground">To</Label>
            <Input id="audit-to" type="date" value={to} min={from || undefined} max={today} onChange={(e) => setTo(e.target.value)} className="mt-1 h-9 bg-card sm:w-40" />
          </div>
        </div>
        {filters}
        {filtered && (
          <Button variant="ghost" size="sm" className="h-9" onClick={() => { setSearch(""); setQ(""); setFrom(""); setTo("") }}>
            <X /> Clear
          </Button>
        )}
        {csvName && (
          <Button size="sm" variant="outline" className="h-9 sm:ml-auto" disabled={!total} onClick={exportCsv}>
            <Download /> Export CSV
          </Button>
        )}
      </div>

      {badRange ? (
        <p className="text-sm text-destructive">The start date must be on or before the end date.</p>
      ) : res.error ? (
        <ErrorState error={res.error} />
      ) : !res.data ? (
        <LoadingRows />
      ) : res.data.events.length === 0 ? (
        <section className="surface p-10 text-center text-sm text-muted-foreground">{filtered ? "Nothing matches. Try other dates or a different search." : emptyText}</section>
      ) : (
        <section className={`surface overflow-hidden ${res.isPlaceholderData ? "opacity-60 transition-opacity" : ""}`}>
          <ul className="divide-y">
            {res.data.events.map((e) => (
              <li key={e.id} className="flex gap-3 px-4 py-3.5 sm:px-5">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted">
                  {e.actor === "system" ? <Bot className="size-4 text-muted-foreground" /> : <History className="size-4 text-muted-foreground" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm break-words">{e.actor === "system" ? <span className="font-medium">Automation</span> : <PersonName id={e.actor} name={nameOf(e.actor)} className="font-medium" />} · {label(e.action)} · <span className="text-muted-foreground">{e.target}</span></p>
                  {e.detail && <p className="mt-0.5 text-xs break-all text-muted-foreground">{e.detail}</p>}
                  {e.reason && <p className="mt-1 rounded-lg bg-muted px-2.5 py-1 text-xs">“{e.reason}”</p>}
                  <p className="mt-1 text-xs text-muted-foreground sm:hidden">{new Date(e.at).toLocaleString()}</p>
                </div>
                <span className="hidden shrink-0 text-xs text-muted-foreground sm:block">{new Date(e.at).toLocaleString()}</span>
              </li>
            ))}
          </ul>
          <div className="flex items-center justify-between gap-3 border-t px-4 py-2.5 text-xs text-muted-foreground sm:px-5">
            <span>{first}–{last} of {total.toLocaleString()}</span>
            <div className="flex items-center gap-1">
              <Button variant="outline" size="icon" className="size-7" disabled={page <= 1 || res.isFetching} onClick={() => setPage((p) => p - 1)} aria-label="Previous page"><ChevronLeft /></Button>
              <span className="px-2 tabular-nums">Page {page} of {pages}</span>
              <Button variant="outline" size="icon" className="size-7" disabled={page >= pages || res.isFetching} onClick={() => setPage((p) => p + 1)} aria-label="Next page"><ChevronRight /></Button>
            </div>
          </div>
        </section>
      )}
    </div>
  )
}
