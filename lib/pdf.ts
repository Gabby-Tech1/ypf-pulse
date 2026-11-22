/**
 * Download what's on screen as a real PDF file, looking exactly like the
 * preview (shared by every YPF app; keep the copies identical).
 *
 *   PDF button   → downloadPdf(): the file downloads straight away, no dialog.
 *   Print button → window.print(): the browser's print preview opens, and
 *                  only the document prints (see .print-area in globals.css).
 *
 * The element is drawn to an image at 2× for crisp text, placed on A4 with a
 * margin, and split over as many pages as it needs. Payslips can be
 * password-protected (the staff number opens them).
 */
import { toCanvas } from "html-to-image"
import { jsPDF } from "jspdf"

export interface PdfOptions {
  /** File name without ".pdf". */
  fileName: string
  /** Opens the PDF only with this password (and stops editing). */
  password?: string
  /** Margin around the content, in millimetres. Documents that bring their own white space use 0. */
  marginMm?: number
  title?: string
}

const A4 = { w: 210, h: 297 }

export async function downloadPdf(el: HTMLElement, opts: PdfOptions) {
  // Fonts and images must be ready, or the PDF shows fallbacks.
  await document.fonts?.ready
  // Documents are always light, like paper, even when the app is in dark mode.
  // The pdf-capture class also reveals print-only parts such as report letterheads.
  const root = document.documentElement
  const wasDark = root.classList.contains("dark")
  if (wasDark) root.classList.remove("dark")
  el.classList.add("pdf-capture")
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  let canvas: HTMLCanvasElement
  try {
    canvas = await toCanvas(el, {
    pixelRatio: 2,
    backgroundColor: "#ffffff",
    cacheBust: true,
    // Leave out on-screen-only controls (buttons, toolbars).
    filter: (n) => !(n instanceof HTMLElement && (n.classList.contains("no-print") || n.dataset.pdfIgnore === "true")),
    style: { margin: "0", boxShadow: "none" },
  })
  } finally {
    el.classList.remove("pdf-capture")
    if (wasDark) root.classList.add("dark")
  }
  const margin = opts.marginMm ?? 10
  const pdf = new jsPDF({
    unit: "mm",
    format: "a4",
    compress: true,
    ...(opts.password ? { encryption: { userPassword: opts.password, ownerPassword: `${opts.password}-ypf-owner`, userPermissions: ["print"] } } : {}),
  })
  pdf.setProperties({ title: opts.title ?? opts.fileName, creator: "YPF Africa" })
  const contentW = A4.w - margin * 2
  const contentH = A4.h - margin * 2
  const pxPerMm = canvas.width / contentW
  const pageHeightPx = Math.floor(contentH * pxPerMm)
  // Split tall content into A4 pages.
  for (let y = 0, page = 0; y < canvas.height; y += pageHeightPx, page++) {
    const sliceH = Math.min(pageHeightPx, canvas.height - y)
    const slice = document.createElement("canvas")
    slice.width = canvas.width
    slice.height = sliceH
    slice.getContext("2d")!.drawImage(canvas, 0, y, canvas.width, sliceH, 0, 0, canvas.width, sliceH)
    if (page > 0) pdf.addPage()
    pdf.addImage(slice.toDataURL("image/jpeg", 0.92), "JPEG", margin, margin, contentW, sliceH / pxPerMm, undefined, "FAST")
  }
  pdf.save(`${opts.fileName.replace(/[^\w.-]+/g, "-")}.pdf`)
}

/** Opens the browser's print preview for the page; only the document (.print-area) prints. */
export function printPage() {
  window.print()
}
