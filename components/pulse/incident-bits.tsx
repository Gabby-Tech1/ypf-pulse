"use client"

/** Small shared pieces for the incident screens. */
import { Check } from "lucide-react"
import { ToneBadge } from "@/components/common"
import { STAGES, STAGE_LABEL, SEV_LABEL, type IncidentSeverity, type IncidentStage } from "@/lib/pulse/respond-types"
import type { Tone } from "@/lib/pulse/types"
import { cn } from "@/lib/utils"

export const SEV_TONE: Record<IncidentSeverity, Tone> = { sev1: "bad", sev2: "warn", sev3: "info" }
export const IncidentSev = ({ s }: { s: IncidentSeverity }) => <ToneBadge tone={SEV_TONE[s]}>{SEV_LABEL[s]}</ToneBadge>
export const StageBadge = ({ s }: { s: IncidentStage }) => <ToneBadge tone={s === "closed" ? "good" : s === "detect" ? "bad" : s === "recover" || s === "review" ? "info" : "warn"} dot={false}>{STAGE_LABEL[s]}</ToneBadge>

/** detect → triage → contain → recover → review → closed, with the current stage marked. */
export function Stepper({ status }: { status: IncidentStage }) {
  const at = STAGES.indexOf(status)
  return (
    <ol className="flex flex-wrap items-center gap-1.5" aria-label="Incident stages">
      {STAGES.map((s, i) => (
        <li key={s} aria-current={i === at ? "step" : undefined} className={cn("flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ring-1", i < at ? "bg-emerald-500/10 text-emerald-700 ring-emerald-500/30 dark:text-emerald-300" : i === at ? "bg-primary text-primary-foreground ring-primary" : "text-muted-foreground ring-border")}>
          {i < at && <Check className="size-3" />}{STAGE_LABEL[s]}
        </li>
      ))}
    </ol>
  )
}
