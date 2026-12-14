"use client"

/** "Open an incident" from an alert: the alert is linked, and the matching playbook is suggested. */
import { useState } from "react"
import { Siren } from "lucide-react"
import { OpenIncidentDialog } from "@/components/pulse/open-incident"
import { Button } from "@/components/ui/button"
import { P } from "@/lib/permissions"
import { useSession } from "@/lib/session"

const PLAYBOOK_FOR: Record<string, string> = { health: "service-outage", security: "account-takeover" }

export function OpenIncidentButton({ alert }: { alert: { id: string; title: string; severity: string; kind: "health" | "security"; subject?: string; serviceName?: string } }) {
  const { can } = useSession()
  const [open, setOpen] = useState(false)
  if (!can(P.INCIDENTS)) return null
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}><Siren /> Open an incident</Button>
      {open && <OpenIncidentDialog onClose={() => setOpen(false)} preset={{ title: alert.title, severity: alert.severity === "critical" ? "sev1" : alert.severity === "high" ? "sev2" : "sev3", category: alert.kind === "health" ? "outage" : "security", services: alert.serviceName ? [alert.serviceName] : [], suggestPlaybook: PLAYBOOK_FOR[alert.kind], links: [{ kind: "alert", refId: alert.id, label: alert.title, href: `/alerts/${alert.id}`, alertKind: alert.kind === "health" ? "service" : "attack" }] }} />}
    </>
  )
}
