"use client"

/**
 * Frame for every report: title, period, Print / PDF and Excel export.
 * Only the report itself prints, on a plain letterhead with the period,
 * who printed it and when.
 */
import { useRef, useState, type ReactNode } from "react"
import { Download, Loader2, Printer } from "lucide-react"
import { toast } from "sonner"
import { downloadPdf } from "@/lib/pdf"
import { Amount, PageHeader } from "@/components/common"
import { ViewSwitch, useReportView } from "@/components/charts"
import { PaginationControls, usePagination } from "@/components/kit/pagination"
import { Button } from "@/components/ui/button"
import { downloadCsv, type Cell } from "@/lib/export"
import { formatDate, formatDateTime } from "@/lib/money"
import { useSession } from "@/lib/session"
import { cn } from "@/lib/utils"

export function ReportShell({
  title,
  description,
  period,
  controls,
  exportName,
  exportRows,
  children,
  charts,
  viewKey,
}: {
  title: string
  description?: ReactNode
  /** Printed under the title, e.g. "1 Jan – 30 Nov 2026". */
  period?: string
  controls?: ReactNode
  exportName?: string
  /** Header row first. */
  exportRows?: () => Cell[][]
  children: ReactNode
  /** The same report as charts; adds a Charts / Table switch (remembered per report). */
  charts?: ReactNode
  viewKey?: string
}) {
  const { me } = useSession()
  const [view, setView] = useReportView(viewKey ?? title)
  const area = useRef<HTMLDivElement>(null)
  return (
    <>
      <PageHeader
        title={title}
        description={description}
        actions={
          <>
            {exportRows && (
              <Button variant="outline" onClick={() => { const [h, ...rows] = exportRows(); downloadCsv(exportName ?? title, h.map(String), rows) }}>
                <Download /> Excel
              </Button>
            )}
            <PdfButton target={() => area.current} fileName={`${exportName ?? title}${period ? ` ${period}` : ""}`} title={title} />
            <Button variant="outline" onClick={() => window.print()}><Printer /> Print</Button>
          </>
        }
      />
      {(controls || charts) && (
        <div className="no-print flex flex-wrap items-center gap-2">
          {controls}
          {charts && <span className="ml-auto"><ViewSwitch value={view} onChange={setView} /></span>}
        </div>
      )}
      <div ref={area} className="print-area space-y-5 print:p-8 print:text-[11px] print:text-black">
        <header className="hidden border-b pb-3 print:block [.pdf-capture_&]:block">
          <p className="text-xs font-semibold tracking-wide text-stone-500 uppercase">YPF Africa · Ghana</p>
          <h1 className="text-xl font-semibold">{title}</h1>
          {period && <p className="text-sm">{period}</p>}
          <p className="mt-1 text-[10px] text-stone-500">Printed by {me?.fullName ?? "—"} on {formatDateTime(new Date().toISOString())}. Figures from posted entries only.</p>
        </header>
        {charts && view === "charts" ? charts : children}
      </div>
    </>
  )
}

export const periodText = (from: string, to: string) => `${formatDate(from)} – ${formatDate(to)}`

/** A titled block of label / amount rows with an optional total and comparison column. */
export function ReportTable({
  title,
  rows,
  total,
  totalLabel = "Total",
  compareLabel,
  currentLabel,
  className,
  empty = "Nothing in this period.",
}: {
  title?: ReactNode
  rows: { label: ReactNode; amount: string; previous?: string; muted?: boolean; indent?: boolean }[]
  total?: string
  totalLabel?: string
  compareLabel?: string
  currentLabel?: string
  className?: string
  empty?: string
}) {
  const compare = compareLabel !== undefined
  const pagination = usePagination(rows)
  return (
    <section className={cn("surface overflow-hidden print:break-inside-avoid print:rounded-none print:border-stone-300 print:shadow-none", className)}>
      {title && <h3 className="border-b bg-muted/40 px-5 py-2.5 text-sm font-semibold print:bg-transparent">{title}</h3>}
      <table className="w-full text-sm">
        {compare && (
          <thead>
            <tr className="border-b text-xs text-muted-foreground">
              <th className="px-5 py-2 text-left font-medium" />
              <th className="px-5 py-2 text-right font-medium">{currentLabel ?? "This period"}</th>
              <th className="px-5 py-2 text-right font-medium">{compareLabel}</th>
            </tr>
          </thead>
        )}
        <tbody>
          {rows.length === 0 && <tr><td className="px-5 py-3 text-muted-foreground" colSpan={3}>{empty}</td></tr>}
          {rows.map((r, i) => (
            <tr key={i} className={cn("border-b last:border-0", (i < pagination.startIndex || i >= pagination.endIndex) && "hidden print:table-row")}>
              <td className={cn("px-5 py-2", r.indent && "pl-9", r.muted && "text-muted-foreground")}>{r.label}</td>
              <td className="px-5 py-2 text-right"><Amount value={r.amount} /></td>
              {compare && <td className="px-5 py-2 text-right text-muted-foreground"><Amount value={r.previous ?? "0.00"} /></td>}
            </tr>
          ))}
        </tbody>
        {total !== undefined && (
          <tfoot>
            <tr className="border-t-2 bg-muted/30 font-semibold print:bg-transparent">
              <td className="px-5 py-2.5">{totalLabel}</td>
              <td className="px-5 py-2.5 text-right"><Amount value={total} /></td>
              {compare && <td />}
            </tr>
          </tfoot>
        )}
      </table>
      {pagination.pageCount > 1 && <div className="no-print flex justify-end border-t px-5 py-2"><PaginationControls page={pagination.page} pageCount={pagination.pageCount} onPageChange={pagination.setPage} /></div>}
    </section>
  )
}

/**
 * PDF downloads the document as a file straight away, looking like the
 * screen; Print opens the browser's print preview. Every report and
 * document has both.
 */
export function PdfButton({ target, fileName, title, password, size, variant = "outline", marginMm }: { target: () => HTMLElement | null; fileName: string; title?: string; password?: string; size?: "sm" | "default"; variant?: "outline" | "ghost" | "default"; marginMm?: number }) {
  const [busy, setBusy] = useState(false)
  return (
    <Button variant={variant} size={size} disabled={busy} onClick={async () => {
      const el = target()
      if (!el) return
      setBusy(true)
      try {
        const name = fileName || document.querySelector("main h1")?.textContent?.trim() || "YPF document"
        await downloadPdf(el, { fileName: name, title: title ?? name, password, marginMm })
        toast.success(password ? "PDF downloaded. It opens with your staff number." : "PDF downloaded")
      } catch {
        toast.error("Couldn't make the PDF. Use Print and choose “Save as PDF” instead.")
      } finally {
        setBusy(false)
      }
    }}>
      {busy ? <Loader2 className="animate-spin" /> : <Download />} PDF
    </Button>
  )
}

/** PDF and Print for screens that aren't a ReportShell: the page's main content. */
export function PrintPageButton({ label = "Print", fileName = "" }: { label?: string; fileName?: string }) {
  return (
    <>
    <PdfButton target={() => document.querySelector("main")} fileName={fileName} />
    <Button
      variant="outline"
      onClick={() => {
        document.body.classList.add("print-page")
        const done = () => { document.body.classList.remove("print-page"); window.removeEventListener("afterprint", done) }
        window.addEventListener("afterprint", done)
        window.print()
      }}
    >
      <Printer /> {label}
    </Button>
    </>
  )
}
