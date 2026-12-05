import type { Metadata, Viewport } from "next"
import type { ReactNode } from "react"
import { inter, mono, serif } from "./fonts"
import "./globals.css"
import { Providers } from "./providers"


export const metadata: Metadata = {
  title: { default: "YPF Pulse", template: "%s · YPF Pulse" },
  description: "Keep YPF running and safe: services, credits, jobs and security for the technical team.",
  applicationName: "YPF Pulse",
  robots: { index: false, follow: false },
  icons: { icon: "/logo.png", apple: "/logo.png" },
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbfbfc" },
    { media: "(prefers-color-scheme: dark)", color: "#141318" },
  ],
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-GB" suppressHydrationWarning>
      <body className={`${inter.variable} ${mono.variable} ${serif.variable} font-sans antialiased`}>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
