"use client"

/**
 * Auto-rotating background carousel for the auth pages' left-hand brand
 * panel. Copied from the YPF UMS so every app signs in with the same look.
 * Used by AuthLayout (sign-in and forgot-password).
 *
 * Design rules:
 *  - No visible navigation arrows or dots (the carousel is decorative; we
 *    don't want users fiddling with it).
 *  - Crossfade transition (4s display + 1.2s fade) — feels intentional
 *    without being distracting.
 *  - All four images are mounted at once with `<Image priority />` on the
 *    first slide; the rest get `loading="lazy"`. Once the first frame is
 *    on-screen there's no LCP penalty from the others.
 *  - Pauses transitions when the document is hidden so background tabs
 *    don't burn battery cycling images nobody is watching.
 */

import Image from "next/image"
import { useEffect, useState } from "react"

import { cn } from "@/lib/utils"

const SLIDES = [
  {
    // The original static brand backdrop the auth pages launched with —
    // kept as the first slide so first paint matches the long-standing
    // look before the rotation kicks in.
    src: "/login.png",
    alt: "YPF Africa members at a community event.",
  },
  {
    src: "/auth/community.webp",
    alt: "Community service event — YPF Africa volunteers and beneficiaries.",
  },
  {
    src: "/auth/advocy.webp",
    alt: "Advocacy gathering — young Africans speaking up for change.",
  },
  {
    src: "/auth/network.webp",
    alt: "Networking event — YPF Africa members connecting and collaborating.",
  },
  {
    src: "/auth/smiles.webp",
    alt: "Smiles on the faces of children supported by YPF Africa programs.",
  },
] as const

const SLIDE_MS = 6000

export function AuthBrandCarousel() {
  const [active, setActive] = useState(0)

  useEffect(() => {
    if (typeof document === "undefined") return
    let timer: ReturnType<typeof setInterval> | null = null

    const start = () => {
      stop()
      timer = setInterval(() => {
        setActive((i) => (i + 1) % SLIDES.length)
      }, SLIDE_MS)
    }
    const stop = () => {
      if (timer) clearInterval(timer)
      timer = null
    }

    const onVisibilityChange = () => {
      if (document.hidden) stop()
      else start()
    }

    start()
    document.addEventListener("visibilitychange", onVisibilityChange)
    return () => {
      stop()
      document.removeEventListener("visibilitychange", onVisibilityChange)
    }
  }, [])

  return (
    <div className="absolute inset-0 overflow-hidden">
      {SLIDES.map((slide, i) => (
        <div
          key={slide.src}
          aria-hidden={i !== active}
          className={cn(
            "absolute inset-0 transition-opacity duration-[1200ms] ease-in-out",
            i === active ? "opacity-100" : "opacity-0",
          )}
        >
          <Image
            src={slide.src}
            alt={slide.alt}
            fill
            priority={i === 0}
            sizes="(min-width: 1024px) 50vw, 100vw"
            className="object-cover"
          />
        </div>
      ))}
    </div>
  )
}
