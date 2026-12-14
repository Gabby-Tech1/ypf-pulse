"use client"

/** Help and guides: what each part of Pulse is for, the keyboard shortcuts, and what is new. */
import Link from "next/link"
import { PageHeader } from "@/components/common"
import { Section } from "@/components/pulse/bits"
import { SHORTCUTS } from "@/components/shell/shortcuts"

const GUIDES: { title: string; href: string; text: string }[] = [
  { title: "Overview", href: "/", text: "Is everything up, safe and paid for? Start here each morning." },
  { title: "Alerts", href: "/alerts", text: "One alert per real problem. Acknowledge it so the on-call person knows someone has it. If it is serious, open an incident from it." },
  { title: "Incidents", href: "/incidents", text: "For anything serious: one person in charge, a timeline, tasks, updates to staff and a review afterwards. Stages: detect, triage, contain, recover, review, closed." },
  { title: "Playbooks", href: "/playbooks", text: "Step-by-step guides. Start one inside an incident and each step becomes a task. Practise one as a game day: nothing in it is real." },
  { title: "Posture", href: "/posture", text: "How YPF is doing, from what Pulse really measured, each figure with its source. A figure nobody measured says so." },
  { title: "Board summary", href: "/summary", text: "One page a month in plain language. Numbers come from Pulse; GTAI can reword; the lead edits and publishes. The board only sees published months." },
  { title: "Status page", href: "/status", text: "What staff see when something is wrong. Keep it plain: no addresses, errors or versions." },
  { title: "Findings, blocks, assets, devices, access", href: "/findings", text: "The security side: weaknesses with owners and deadlines, what is blocked, what we watch, which devices and accounts are in use." },
  { title: "Reports from outside", href: "/disclosures", text: "Weaknesses reported through the public form. Read them, decide, and thank the reporter." },
  { title: "Integrations", href: "/integrations", text: "What Pulse is connected to and how to connect the rest." },
]

export default function HelpPage() {
  return (
    <>
      <PageHeader title="Help & guides" description="How Pulse works. It only shows what it measured, and it never changes anything by itself except three reversible blocks you can undo." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="What each page is for"><ul className="divide-y">{GUIDES.map((g) => <li key={g.title} className="px-5 py-3 text-sm"><Link href={g.href} className="font-medium text-primary hover:underline">{g.title}</Link><p className="text-muted-foreground">{g.text}</p></li>)}</ul></Section>
        <div className="space-y-4">
          <Section title="Keyboard shortcuts" description="Press ? anywhere to see these"><ul className="divide-y">{SHORTCUTS.map(([k, v]) => <li key={k} className="flex items-center justify-between gap-4 px-5 py-2.5 text-sm"><span className="text-muted-foreground">{v}</span><kbd className="rounded-md border bg-muted px-2 py-0.5 font-sans text-xs whitespace-nowrap">{k}</kbd></li>)}</ul></Section>
          <Section id="whats-new" title="What's new">
            <ul className="space-y-2 p-5 text-sm"><li><strong>Incidents and playbooks:</strong> run a serious problem from detection to review, with tasks, updates to the status page and a blameless review.</li><li><strong>Game day:</strong> practise a playbook without raising any alarm.</li><li><strong>Posture and the board summary:</strong> every figure labelled with where it came from.</li><li><strong>Reports from outside, security.txt and a weekly digest.</strong></li></ul>
          </Section>
        </div>
      </div>
    </>
  )
}
