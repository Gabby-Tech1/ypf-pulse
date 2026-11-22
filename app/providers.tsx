"use client"

import { useEffect, useState, type ReactNode } from "react"
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query"
import { ThemeProvider } from "next-themes"
import { Toaster } from "sonner"
import { StepUpProvider } from "@/components/step-up"
import { onMockChange } from "@/lib/data"
import { SessionProvider } from "@/lib/session"

/** Refetch when the mock changes on its own (e.g. a simulated Paystack callback). */
function MockSync() {
  const qc = useQueryClient()
  useEffect(() => {
    const off = onMockChange(() => void qc.invalidateQueries())
    return () => {
      off()
    }
  }, [qc])
  return null
}

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, retry: false, refetchOnWindowFocus: true } } }),
  )
  return (
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem disableTransitionOnChange>
      <QueryClientProvider client={client}>
        <MockSync />
        <SessionProvider>
          <StepUpProvider>{children}</StepUpProvider>
        </SessionProvider>
        <Toaster richColors position="top-right" />
      </QueryClientProvider>
    </ThemeProvider>
  )
}
