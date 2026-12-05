"use client"

import type { ReactNode } from "react"
import Image from "next/image"
import { CheckCircle2, Lock, ShieldCheck, Sparkles } from "lucide-react"
import { AuthBrandCarousel } from "@/components/auth-brand-carousel"

/** Split-screen layout shared by every sign-in page. */
export function AuthLayout({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  return (
    <main className="grid min-h-dvh bg-background lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden overflow-hidden bg-[#2D1248] p-10 text-white lg:flex lg:flex-col">
        {/* The YPF sign-in look, shared with the UMS: rotating photos of YPF's
            work under a purple overlay so the words stay readable. */}
        <AuthBrandCarousel />
        <div aria-hidden className="absolute inset-0 bg-gradient-to-br from-[#4C1F78]/85 via-[#4C1F78]/80 to-[#2D1248]/85" />
        <div aria-hidden className="absolute inset-0 opacity-10">
          <div className="absolute top-20 left-20 size-64 rounded-full bg-[#FF7F0B] blur-3xl" />
          <div className="absolute right-20 bottom-20 size-96 rounded-full bg-[#005F56] blur-3xl" />
        </div>
        <div className="relative flex items-center gap-3">
          <Image src="/logo.png" alt="YPF Africa" width={40} height={40} className="rounded-xl bg-white p-1" />
          <div className="leading-tight"><p className="font-semibold">YPF Pulse</p><p className="text-xs text-white/60">Youths Pioneering a Future Africa</p></div>
        </div>

        <div className="relative my-auto max-w-lg space-y-8 py-10">
          <h1 className="text-4xl leading-[1.1] font-semibold tracking-tight text-balance">Keep YPF running and safe.</h1>
          <ul className="space-y-3 text-[15px] text-white/80">
            <li className="flex gap-3"><ShieldCheck className="mt-0.5 size-5 shrink-0 text-[#FFA552]" />Two-step sign-in on every account</li>
            <li className="flex gap-3"><Lock className="mt-0.5 size-5 shrink-0 text-[#FFA552]" />Only the technical team gets in, with two-step sign-in and a PIN for big actions</li>
            <li className="flex gap-3"><Sparkles className="mt-0.5 size-5 shrink-0 text-[#FFA552]" />Up/down, credits and attacks in one place, with GTAI to explain them</li>
          </ul>
          {/* A glimpse of the product */}
          <div className="relative pb-20">
            <div className="rounded-2xl border border-white/15 bg-white/10 p-4 shadow-2xl backdrop-blur-md">
              <div className="flex items-center gap-3">
                <span className="flex size-9 items-center justify-center rounded-xl bg-white/15"><CheckCircle2 className="size-5 text-emerald-300" /></span>
                <div className="min-w-0 flex-1"><p className="text-sm font-medium">Backup checked</p><p className="text-xs text-white/60">Nightly database backup · test restore passed</p></div>
                <span className="font-mono text-sm">02:00</span>
              </div>
            </div>
            <div className="absolute bottom-2 left-24 w-60 rotate-2 rounded-2xl border border-white/15 bg-white/10 p-3 text-xs shadow-2xl backdrop-blur-md">
              <p className="text-white/60">Uptime · ums.ypfafrica.org</p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/15"><div className="h-full w-[99%] rounded-full bg-[#FFA552]" /></div>
              <p className="mt-1.5 text-white/80">99.9% this month · all checks green</p>
            </div>
          </div>
        </div>
        <p className="relative text-xs text-white/50">Same account as the YPF UMS.</p>
      </section>

      <section className="flex flex-col px-4 py-8 sm:px-10">
        <div className="flex items-center gap-2.5 lg:hidden">
          <Image src="/logo.png" alt="YPF Africa" width={34} height={34} className="rounded-lg ring-1 ring-border" />
          <span className="font-semibold">YPF Pulse</span>
        </div>
        <div className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center py-10">{children}</div>
        <div className="mx-auto w-full max-w-[400px] text-center text-xs text-muted-foreground">{footer ?? <>Protected by two-step sign-in · <span className="whitespace-nowrap">© YPF Africa</span></>}</div>
      </section>
    </main>
  )
}
