"use client"

/** Search results: alerts, findings, incidents, services, assets and reports that match, only what you may see. */
import { Suspense, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useQuery } from "@tanstack/react-query"
import { Search } from "lucide-react"
import { EmptyState, ErrorState, LoadingRows, PageHeader, ToneBadge } from "@/components/common"
import { Input } from "@/components/ui/input"
import { pulse } from "@/lib/data"

export default function Page() { return <Suspense><SearchPage /></Suspense> }

function SearchPage() {
  const sp = useSearchParams()
  const router = useRouter()
  const term = sp.get("q") ?? ""
  const [text, setText] = useState(term)
  const q = useQuery({ queryKey: ["search", term], queryFn: () => pulse.search(term), enabled: term.trim().length >= 2 })
  const groups = new Map<string, NonNullable<typeof q.data>>()
  for (const h of q.data ?? []) groups.set(h.kind, [...(groups.get(h.kind) ?? []), h])
  return (
    <>
      <PageHeader title="Search" description="Alerts, findings, incidents, services, assets and reports. You only see what your role allows." />
      <form onSubmit={(e) => { e.preventDefault(); router.replace(`/search?q=${encodeURIComponent(text.trim())}`) }} className="flex gap-2"><Input autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="Type at least two letters" aria-label="Search" /></form>
      {term.trim().length < 2 ? <EmptyState icon={Search} title="Type to search" /> : q.error ? <ErrorState error={q.error} /> : !q.data ? <LoadingRows /> : !q.data.length ? <EmptyState icon={Search} title="Nothing found" description={`No results for “${term}”.`} /> : (
        <div className="space-y-4">{[...groups.entries()].map(([kind, hits]) => (
          <section key={kind} className="surface overflow-hidden"><h2 className="border-b px-5 py-2.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{kind}s</h2>
            <ul className="divide-y">{hits.map((h) => <li key={h.id}><Link href={h.href} className="flex items-center gap-3 px-5 py-3 text-sm hover:bg-muted/50"><span className="min-w-0 flex-1 truncate">{h.title}</span>{h.ref && <ToneBadge tone="muted" dot={false}>{h.ref}</ToneBadge>}</Link></li>)}</ul></section>
        ))}</div>
      )}
    </>
  )
}
