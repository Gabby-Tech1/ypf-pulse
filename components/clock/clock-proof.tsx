"use client"

/**
 * Proof for clocking in: a selfie taken with the camera at that moment (no
 * gallery uploads) and the phone's location. Both are sent with the clock-in;
 * the server adds the time and checks the location against YPF's work sites.
 */
import { useCallback, useEffect, useRef, useState } from "react"
import { Camera, LocateFixed, Loader2, RefreshCw, TriangleAlert } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DATA_SOURCE } from "@/lib/data"

export interface Location { lat: number; lng: number; accuracy: number }

/**
 * Stand-ins for the camera and GPS: in the demo, and when running locally
 * (`next dev`), where the browser may block both (e.g. Claude's browser pane,
 * or a Mac with Location Services off). Never in a production build.
 */
const STAND_INS = DATA_SOURCE === "mock" || process.env.NODE_ENV === "development"
const STAND_IN_LABEL = DATA_SOURCE === "mock" ? "Demo only" : "Local testing only"

/** Live camera with a capture button. Returns a small JPEG (about 320 px) as a data URL. */
export function SelfieCamera({ onCapture, photo }: { onCapture: (dataUrl: string | null) => void; photo: string | null }) {
  const video = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const [state, setState] = useState<"idle" | "starting" | "live" | "error">("idle")
  const [error, setError] = useState("")
  const stop = useCallback(() => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null }, [])
  const start = useCallback(async () => {
    setState("starting")
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("This browser can't use the camera.")
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 } }, audio: false })
      stream.current = s
      if (video.current) { video.current.srcObject = s; await video.current.play() }
      setState("live")
    } catch (e) {
      setState("error")
      setError(e instanceof Error && e.name === "NotAllowedError" ? "Camera permission was refused. Allow the camera for this site, then try again." : e instanceof Error ? e.message : "The camera isn't available.")
    }
  }, [])
  useEffect(() => stop, [stop])
  const capture = () => {
    const v = video.current
    if (!v) return
    const w = 320, h = Math.round((v.videoHeight / v.videoWidth) * w) || 240
    const c = document.createElement("canvas")
    c.width = w
    c.height = h
    const ctx = c.getContext("2d")!
    ctx.translate(w, 0)
    ctx.scale(-1, 1)
    ctx.drawImage(v, 0, 0, w, h)
    onCapture(c.toDataURL("image/jpeg", 0.7))
    stop()
    setState("idle")
  }
  /** Demo only: when the demo runs where there's no camera, a drawn placeholder stands in. */
  const demoPhoto = () => {
    const c = document.createElement("canvas")
    c.width = 320
    c.height = 240
    const ctx = c.getContext("2d")!
    const g = ctx.createLinearGradient(0, 0, 320, 240)
    g.addColorStop(0, "#4c1f78")
    g.addColorStop(1, "#005f56")
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 320, 240)
    ctx.fillStyle = "rgba(255,255,255,.85)"
    ctx.beginPath(); ctx.arc(160, 100, 42, 0, Math.PI * 2); ctx.fill()
    ctx.beginPath(); ctx.ellipse(160, 215, 80, 55, 0, Math.PI, 0); ctx.fill()
    ctx.fillStyle = "#fff"; ctx.font = "bold 14px sans-serif"; ctx.textAlign = "center"; ctx.fillText("DEMO PHOTO", 160, 26)
    onCapture(c.toDataURL("image/jpeg", 0.7))
    setState("idle")
  }

  if (photo) return (
    <div className="space-y-2">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={photo} alt="Your selfie" className="aspect-[4/3] w-full rounded-xl object-cover" />
      <Button size="sm" variant="ghost" onClick={() => { onCapture(null); void start() }}><RefreshCw /> Retake</Button>
    </div>
  )
  return (
    <div className="space-y-2">
      <div className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-xl bg-muted">
        <video ref={video} playsInline muted className={state === "live" ? "absolute inset-0 size-full -scale-x-100 object-cover" : "hidden"} />
        {state === "live" && <div aria-hidden className="pointer-events-none absolute inset-[18%] rounded-[50%] border-2 border-white/70" />}
        {state === "idle" && <Button onClick={() => void start()}><Camera /> Take a selfie</Button>}
        {state === "starting" && <Loader2 className="size-6 animate-spin text-muted-foreground" />}
        {state === "error" && <div className="space-y-2 p-4 text-center text-sm"><TriangleAlert className="mx-auto size-6 text-[color:var(--attention)]" /><p>{error}</p><Button size="sm" variant="outline" onClick={() => void start()}>Try again</Button></div>}
      </div>
      {state === "live" && <Button className="w-full" onClick={capture}><Camera /> Capture</Button>}
      {state === "error" && STAND_INS && <Button size="sm" variant="outline" className="w-full border-dashed" onClick={demoPhoto}><Camera /> {STAND_IN_LABEL}: use a placeholder photo</Button>}
    </div>
  )
}

/** Asks the phone where it is. Returns null when the person refuses or it isn't available. */
export function useLocation() {
  const [loc, setLoc] = useState<Location | null>(null)
  const [state, setState] = useState<"idle" | "finding" | "found" | "error">("idle")
  const [error, setError] = useState("")
  const find = useCallback(() => {
    if (!navigator.geolocation) { setState("error"); setError("This device can't share its location."); return }
    setState("finding")
    navigator.geolocation.getCurrentPosition(
      (p) => { setLoc({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }); setState("found") },
      (e) => { setState("error"); setError(e.code === e.PERMISSION_DENIED ? "Location permission was refused. Allow location for this site, then try again." : "Couldn't find your location. Move near a window and try again.") },
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 0 },
    )
  }, [])
  /** Demo only: pretend to be at a given place when the demo runs without GPS. */
  const demo = (l: Location) => { setLoc(l); setState("found") }
  return { loc, state, error, find, demo, reset: () => { setLoc(null); setState("idle") } }
}

export function LocationStatus({ l, sites, onDemo }: { l: ReturnType<typeof useLocation>; sites: { name: string; lat: number; lng: number }[]; onDemo?: boolean }) {
  return (
    <div className="space-y-2 rounded-xl border p-3 text-sm">
      <div className="flex items-center gap-2">
        <LocateFixed className="size-4 text-muted-foreground" />
        <span className="flex-1">{l.state === "found" && l.loc ? `Location found (±${Math.round(l.loc.accuracy)} m)` : l.state === "finding" ? "Finding your location…" : l.state === "error" ? l.error : "Your location is checked against YPF's work sites."}</span>
        {(l.state === "idle" || l.state === "error") && <Button size="sm" variant="outline" onClick={l.find}>Share location</Button>}
      </div>
      {l.state === "error" && onDemo && STAND_INS && (
        <div className="flex flex-wrap gap-1.5"><span className="text-xs text-muted-foreground">{STAND_IN_LABEL}: pretend to be at</span>{sites.slice(0, 2).map((x) => <Button key={x.name} size="sm" variant="outline" className="h-7 border-dashed px-2 text-xs" onClick={() => l.demo({ lat: x.lat + 0.0003, lng: x.lng, accuracy: 18 })}>{x.name.split(",")[0]}</Button>)}<Button size="sm" variant="outline" className="h-7 border-dashed px-2 text-xs" onClick={() => l.demo({ lat: 5.6037, lng: -0.187, accuracy: 30 })}>Somewhere else</Button></div>
      )}
    </div>
  )
}

/** Distance in metres between two points (same formula the server uses). */
export function metres(aLat: number, aLng: number, bLat: number, bLng: number) {
  const R = 6_371_000, rad = Math.PI / 180
  const x = Math.sin(((bLat - aLat) * rad) / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(((bLng - aLng) * rad) / 2) ** 2
  return Math.round(2 * R * Math.asin(Math.sqrt(x)))
}
export const deviceName = () => { const ua = typeof navigator !== "undefined" ? navigator.userAgent : ""; const os = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iPhone" : /Mac/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : "Device"; const br = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : /Firefox\//.test(ua) ? "Firefox" : "Browser"; return `${os} · ${br}` }
