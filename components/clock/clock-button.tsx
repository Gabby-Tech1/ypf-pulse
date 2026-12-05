"use client"

/**
 * The Clock in button in the top bar, and the drawer behind it. Clock-ins go
 * to HR in YPF People; you see only your own days.
 */
import { useEffect, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Clock, ImageOff, LogIn, LogOut, MapPin, ShieldCheck, TriangleAlert } from "lucide-react"
import { toast } from "sonner"
import { LocationStatus, SelfieCamera, deviceName, metres, useLocation } from "@/components/clock/clock-proof"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet"
import { errorMessage } from "@/lib/api-error"
import { clock, workedHours, type ClockEntry, type Site } from "@/lib/clock/clock"
import { DATA_SOURCE } from "@/lib/data"
import { useSession } from "@/lib/session"
import { cn } from "@/lib/utils"

const SITE: Record<Site, string> = { OFFICE: "Office", FIELD: "Field", REMOTE: "Remote" }
const time = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "—")
const hm = (h: number) => `${Math.floor(h)}h ${String(Math.round((h % 1) * 60)).padStart(2, "0")}m`
const dist = (m: number | null) => (m === null ? "—" : m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m} m`)

function Note({ tone, title, children }: { tone: "warn" | "good"; title?: string; children: React.ReactNode }) {
  return <div className={cn("rounded-xl border p-3 text-sm", tone === "warn" ? "border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-100" : "border-emerald-500/30 bg-emerald-500/10 text-emerald-900 dark:text-emerald-100")}>{title && <p className="font-medium">{title}</p>}{children}</div>
}

/** Today's clock-in for the signed-in person, with a short label like "On the clock · 3h 12m". */
export function useClockStatus() {
  const { me } = useSession()
  const [, tick] = useState(0)
  const q = useQuery({ queryKey: ["clock", me?.constituentId], queryFn: () => clock.today(me!), enabled: !!me })
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 60_000); return () => clearInterval(t) }, [])
  const t = q.data?.today ?? null
  const on = !!t && !t.out
  return { t, on, label: !t ? "Clock in" : on ? `Clock out · ${hm(workedHours(t))}` : `Clocked out · ${hm(workedHours(t))}`, detail: !t ? "Selfie and location, sent to HR" : on ? `On the clock since ${time(t.in)}` : `${time(t.in)}–${time(t.out)} today` }
}

/** The clock-in pop-up (a drawer from the side), opened from the + menu. */
export function ClockSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t, on } = useClockStatus()
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="gap-0 overflow-y-auto">
        <div className="border-b px-6 py-5"><SheetTitle className="text-lg font-semibold">{!t ? "Clock in" : on ? "You're on the clock" : "Done for today"}</SheetTitle><SheetDescription className="text-sm text-muted-foreground">{new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })} · goes to HR in YPF People</SheetDescription></div>
        <div className="space-y-6 px-6 py-5">{open && <ClockPanel />}</div>
      </SheetContent>
    </Sheet>
  )
}

/** The Clock in entry in the floating + menu, styled like the other quick actions. */
export function ClockDockItem({ menu, delay, onOpen }: { menu: boolean; delay: number; onOpen: () => void }) {
  const { on, label, detail } = useClockStatus()
  return (
    <button role="menuitem" tabIndex={menu ? 0 : -1} onClick={onOpen} style={{ transitionDelay: menu ? `${delay}ms` : "0ms" }} className="group flex items-center gap-3 rounded-full border bg-card py-1.5 pr-1.5 pl-4 shadow-lg transition-all hover:border-primary/40 hover:shadow-xl">
      <span className="text-right"><span className="block text-sm font-medium">{label}</span><span className="block text-[11px] text-muted-foreground">{detail}</span></span>
      <span className={cn("relative flex size-9 items-center justify-center rounded-full transition-colors", on ? "bg-emerald-500/15 text-emerald-700 group-hover:bg-emerald-600 group-hover:text-white dark:text-emerald-300" : "bg-accent text-accent-foreground group-hover:bg-primary group-hover:text-primary-foreground")}>
        <Clock className="size-4" />
        {on && <span className="absolute top-0.5 right-0.5 flex size-2"><span className="absolute inset-0 animate-ping rounded-full bg-emerald-500 opacity-60" /><span className="relative size-2 rounded-full bg-emerald-500" /></span>}
      </span>
    </button>
  )
}

/** Clock in or out, and your recent days. Used in the pop-up and on the Clock in page. */
export function ClockPanel() {
  const qc = useQueryClient()
  const { me } = useSession()
  const q = useQuery({ queryKey: ["clock", me?.constituentId], queryFn: () => clock.today(me!), enabled: !!me })
  const [site, setSite] = useState<Site>("OFFICE")
  const [place, setPlace] = useState("")
  const [photo, setPhoto] = useState<string | null>(null)
  const l = useLocation()
  const done = () => void qc.invalidateQueries({ queryKey: ["clock"] })
  const payload = () => ({ photo, lat: l.loc?.lat ?? null, lng: l.loc?.lng ?? null, accuracy: l.loc?.accuracy ?? null, device: deviceName() })
  const cin = useMutation({ mutationFn: () => clock.clockIn(me!, { site, place, ...payload() }), onSuccess: (c) => { toast.success(c.flags.length ? "Clocked in. HR will check a couple of things." : "Clocked in. Have a good day!"); setPhoto(null); l.reset(); done() }, onError: (e) => toast.error(errorMessage(e)) })
  const cout = useMutation({ mutationFn: () => clock.clockOut(me!, payload()), onSuccess: (c) => { toast.success(`Clocked out after ${hm(workedHours(c))}. Have a good evening!`); setPhoto(null); l.reset(); done() }, onError: (e) => toast.error(errorMessage(e)) })
  if (!q.data) return <p className="text-sm text-muted-foreground">Loading…</p>
  const { today: t, recent, sites, policy } = q.data
  const office = sites.find((x) => x.kind === "OFFICE")
  const away = site === "OFFICE" && l.loc && office ? metres(l.loc.lat, l.loc.lng, office.lat, office.lng) : null
  const warnings = [
    ...(away !== null && away > policy.officeRadiusM ? [`You're ${dist(away)} from the office. Choose Field if you're working elsewhere, or it'll be flagged.`] : []),
    ...(l.loc && l.loc.accuracy > policy.maxAccuracyM ? [`Your location is rough (±${Math.round(l.loc.accuracy)} m). Step outside or near a window for a better fix.`] : []),
  ]
  const needLoc = policy.requireLocation && site !== "REMOTE"
  const ready = (!policy.requirePhoto || !!photo) && (!needLoc || !!l.loc) && (site !== "FIELD" || place.trim().length >= 3)
  const past = recent.filter((r) => r.id !== t?.id)
  return (
    <>
      {!t ? (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2">{(Object.keys(SITE) as Site[]).map((s) => <Button key={s} type="button" variant={site === s ? "default" : "outline"} onClick={() => setSite(s)}>{SITE[s]}</Button>)}</div>
          {site !== "OFFICE" && <div className="relative"><MapPin className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" value={place} onChange={(e) => setPlace(e.target.value)} placeholder={site === "FIELD" ? "Where? e.g. Legon campus" : "Working from home"} aria-label="Where" /></div>}
          <div><p className="mb-1.5 text-sm font-medium">1. Selfie</p><SelfieCamera photo={photo} onCapture={setPhoto} /></div>
          <div><p className="mb-1.5 text-sm font-medium">2. Location{site === "REMOTE" && <span className="font-normal text-muted-foreground"> (optional when remote)</span>}</p><LocationStatus l={l} sites={sites} onDemo /></div>
          {warnings.map((w) => <Note key={w} tone="warn">{w}</Note>)}
          <Button className="h-12 w-full text-base" disabled={!ready || cin.isPending} onClick={() => cin.mutate()}><LogIn /> Clock in</Button>
          <p className="flex items-start gap-2 text-xs text-muted-foreground"><ShieldCheck className="mt-0.5 size-3.5 shrink-0" /> Your photo and location go to HR only, and photos are deleted after {policy.keepPhotosDays} days.</p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center gap-4">
            {t.proofIn.photo ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={t.proofIn.photo} alt="Your clock-in selfie" className="size-16 rounded-xl object-cover" /> : <span className="flex size-16 items-center justify-center rounded-xl bg-muted"><ImageOff className="size-5 text-muted-foreground" /></span>}
            <div><p className="text-3xl font-semibold tabular-nums">{time(t.in)}{t.out && ` – ${time(t.out)}`}</p><p className="text-sm text-muted-foreground">{SITE[t.site]} · {t.place}{t.late && " · late"} · {hm(workedHours(t))}{!t.out && " so far"}</p></div>
          </div>
          {t.proofIn.distanceM !== null && <p className="text-xs text-muted-foreground">{dist(t.proofIn.distanceM)} from {t.proofIn.siteName}</p>}
          {t.flags.length > 0 && <Note tone="warn" title="HR will check">{t.flags.join(" · ")}</Note>}
          {!t.out && (
            <>
              {policy.requirePhoto && <div><p className="mb-1.5 text-sm font-medium">1. Selfie</p><SelfieCamera photo={photo} onCapture={setPhoto} /></div>}
              {t.site !== "REMOTE" && <div>{policy.requirePhoto && <p className="mb-1.5 text-sm font-medium">2. Location</p>}<LocationStatus l={l} sites={sites} onDemo /></div>}
              <Button variant="outline" className="h-12 w-full text-base" disabled={(policy.requirePhoto && !photo) || (t.site !== "REMOTE" && policy.requireLocation && !l.loc) || cout.isPending} onClick={() => cout.mutate()}><LogOut /> Clock out</Button>
            </>
          )}
        </div>
      )}
      <section className="space-y-2">
        <h3 className="text-sm font-semibold">My recent days</h3>
        {past.length === 0 ? <p className="text-sm text-muted-foreground">Nothing yet. Your days show here; only you and HR can see them.</p> : (
          <ul className="divide-y text-sm">{past.map((r: ClockEntry) => <li key={r.id} className="flex items-center justify-between gap-3 py-2"><span>{new Date(`${r.date}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })} · {SITE[r.site]}</span><span className="flex items-center gap-2 tabular-nums text-muted-foreground">{r.flags.length > 0 && <TriangleAlert className="size-3.5 text-amber-500" aria-label="HR will check" />}{time(r.in)}–{time(r.out)} · {r.out ? hm(workedHours(r)) : "no clock-out"}</span></li>)}</ul>
        )}
        <p className="text-xs text-muted-foreground">HR turns these into your timesheet for payroll. Forgot to clock out? Tell HR and they&apos;ll fix the day.{DATA_SOURCE === "mock" && " (Demo: saved in this browser only.)"}</p>
      </section>
    </>
  )
}
