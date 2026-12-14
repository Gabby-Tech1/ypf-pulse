"use client"

/**
 * ⌘K: jump to any page, start any action, or find a record by number or name.
 * Built from the module registry, so new modules appear here automatically.
 */
import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useQuery } from "@tanstack/react-query"
import { Command } from "cmdk"
import { BookMarked, FileWarning, Search, Server, ShieldAlert, Siren } from "lucide-react"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { pulse } from "@/lib/data"
import { formatMoney } from "@/lib/money"
import { P } from "@/lib/permissions"
import { MODULES, visible } from "@/lib/platform/modules"
import { useSession } from "@/lib/session"

export function useCommandMenu() {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setOpen((o) => !o)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])
  return { open, setOpen }
}

const itemCls =
  "flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm text-foreground aria-selected:bg-accent aria-selected:text-accent-foreground [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground"
const groupCls = "px-1 pb-2 [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground"

export function CommandMenu({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter()
  const { can, me } = useSession()
  const go = (href: string) => {
    onOpenChange(false)
    router.push(href)
  }
  const [term, setTerm] = useState("")
  const [debounced, setDebounced] = useState("")
  useEffect(() => { const t = setTimeout(() => setDebounced(term.trim()), 200); return () => clearTimeout(t) }, [term])
  const records = useQuery({
    queryKey: ["command-records", debounced],
    enabled: open && debounced.length >= 2,
    staleTime: 15_000,
    queryFn: async () => (await pulse.search(debounced)).map((r) => ({ id: r.id, icon: r.kind === "service" ? Server : r.kind === "finding" ? FileWarning : r.kind === "incident" ? ShieldAlert : r.kind === "playbook" ? BookMarked : Siren, title: r.title, ref: r.ref, amount: null as string | null, href: r.href })),
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="top-[18%] translate-y-0 overflow-hidden p-0 sm:max-w-xl" showCloseButton={false}>
        <DialogTitle className="sr-only">Search</DialogTitle>
        <Command loop className="flex max-h-[min(520px,70vh)] flex-col">
          <div className="flex items-center gap-2 border-b px-4">
            <Search className="size-4 text-muted-foreground" />
            <Command.Input autoFocus value={term} onValueChange={setTerm} placeholder="Search pages, services, findings or alerts…" className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
            <kbd className="rounded border px-1.5 py-0.5 text-[10px] text-muted-foreground">ESC</kbd>
          </div>
          <Command.List className="overflow-y-auto p-1">
            <Command.Empty className="px-4 py-10 text-center text-sm text-muted-foreground">No results.</Command.Empty>
            {MODULES.filter((m) => m.status === "live").map((m) => (
              <div key={m.id}>
                <Command.Group heading="Actions" className={groupCls}>
                  {m.actions.filter((a) => visible(a, can, me?.roles ?? [])).map((a) => (
                    <Command.Item key={a.id} value={`${a.label} ${a.description} ${(a.keywords ?? []).join(" ")}`} onSelect={() => go(a.href)} className={itemCls}>
                      <a.icon />
                      <span className="flex-1">{a.label}</span>
                      <span className="text-xs text-muted-foreground">{a.description}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
                <Command.Group heading={`${m.name} pages`} className={groupCls}>
                  {m.sections.flatMap((s) => s.items.filter((i) => visible(i, can, me?.roles ?? [])).map((i) => (
                    <Command.Item key={i.href} value={`${i.label} ${s.label ?? ""} ${i.description ?? ""} ${(i.keywords ?? []).join(" ")}`} onSelect={() => go(i.href)} className={itemCls}>
                      <i.icon />
                      <span className="flex-1">{i.label}</span>
                      {s.label && <span className="text-xs text-muted-foreground">{s.label}</span>}
                    </Command.Item>
                  )))}
                </Command.Group>
              </div>
            ))}
            {debounced.length >= 2 && <Command.Group heading="Search" className={groupCls}><Command.Item forceMount value={`all results ${debounced}`} onSelect={() => go(`/search?q=${encodeURIComponent(debounced)}`)} className={itemCls}><Search /><span className="flex-1">See every result for “{debounced}”</span></Command.Item></Command.Group>}
            {!!records.data?.length && (
              <Command.Group heading="Documents" className={groupCls}>
                {records.data.map((r) => (
                  <Command.Item key={r.id} forceMount value={`${r.id} ${r.ref ?? ""} ${r.title}`} onSelect={() => go(r.href)} className={itemCls}>
                    <r.icon />
                    <span className="flex-1 truncate">{r.title}</span>
                    <span className="font-mono text-xs text-muted-foreground">{r.ref}</span>
                    {r.amount && <span className="tabular w-28 text-right text-xs">{formatMoney(r.amount)}</span>}
                  </Command.Item>
                ))}
              </Command.Group>
            )}
          </Command.List>
          <div className="flex items-center gap-4 border-t px-4 py-2 text-xs text-muted-foreground">
            <span><kbd className="rounded border px-1">↑</kbd> <kbd className="rounded border px-1">↓</kbd> to move</span>
            <span><kbd className="rounded border px-1">↵</kbd> to open</span>
          </div>
        </Command>
      </DialogContent>
    </Dialog>
  )
}
