"use client"

/** Integrations: what Pulse is connected to, and exactly what to do about what isn't. */
import { useQuery } from "@tanstack/react-query"
import { ErrorState, LoadingRows, PageHeader, ToneBadge } from "@/components/common"
import { pulse } from "@/lib/data"

export default function IntegrationsPage() {
  const q = useQuery({ queryKey: ["integrations"], queryFn: () => pulse.integrations() })
  if (q.error) return <ErrorState error={q.error} />
  if (!q.data) return <LoadingRows rows={5} />
  const off = q.data.filter((i) => !i.connected).length
  return (
    <>
      <PageHeader title="Integrations" description={off ? `${off} thing${off === 1 ? " isn't" : "s aren't"} connected yet. Pulse never pretends: anything not connected is shown as not measured. Each card says how to connect it.` : "Everything Pulse can use is connected."} />
      <div className="grid gap-4 md:grid-cols-2">{q.data.map((i) => (
        <article key={i.key} className="surface space-y-2 p-5">
          <div className="flex items-center gap-2"><h2 className="mr-auto font-semibold">{i.name}</h2><span className="text-[11px] text-muted-foreground">{i.area}</span><ToneBadge tone={i.connected ? "good" : "warn"}>{i.connected ? "Connected" : "Not connected"}</ToneBadge></div>
          <p className="text-sm">{i.detail}</p>
          {!i.connected && <p className="rounded-lg bg-muted/60 p-3 text-xs"><span className="font-medium">To connect:</span> {i.setup}</p>}
        </article>
      ))}</div>
    </>
  )
}
