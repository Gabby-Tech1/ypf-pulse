"use client"

import { useEffect, useState } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export const TABLE_PAGE_SIZE = 10

export function usePagination<T>(rows: readonly T[], resetKey?: unknown) {
  const [page, setPage] = useState(1)
  const pageCount = Math.max(1, Math.ceil(rows.length / TABLE_PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const startIndex = (currentPage - 1) * TABLE_PAGE_SIZE
  const endIndex = Math.min(startIndex + TABLE_PAGE_SIZE, rows.length)

  useEffect(() => {
    setPage(1)
  }, [resetKey])

  useEffect(() => {
    setPage((current) => Math.min(current, pageCount))
  }, [pageCount])

  return {
    page: currentPage,
    pageCount,
    startIndex,
    endIndex,
    pageRows: rows.slice(startIndex, endIndex),
    setPage,
  }
}

export function PaginationControls({
  page,
  pageCount,
  onPageChange,
  className,
}: {
  page: number
  pageCount: number
  onPageChange: (page: number) => void
  className?: string
}) {
  if (pageCount <= 1) return null

  return (
    <nav aria-label="Table pagination" className={cn("flex items-center gap-2", className)}>
      <span className="whitespace-nowrap text-xs text-muted-foreground" aria-live="polite">Page {page} of {pageCount}</span>
      <Button size="icon-sm" variant="outline" aria-label="Previous page" disabled={page <= 1} onClick={() => onPageChange(page - 1)}><ChevronLeft /></Button>
      <Button size="icon-sm" variant="outline" aria-label="Next page" disabled={page >= pageCount} onClick={() => onPageChange(page + 1)}><ChevronRight /></Button>
    </nav>
  )
}
