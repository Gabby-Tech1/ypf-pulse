import localFont from "next/font/local"

/**
 * Fonts are bundled with the app (variable, Latin) instead of fetched from
 * Google Fonts at build time: Google started serving font URLs that
 * Next 16.0's Turbopack can't resolve, which broke every Vercel build.
 * Files come from Fontsource (SIL Open Font License, see fonts/LICENSE.md).
 */

export const inter = localFont({ src: "./fonts/inter-latin-wght-normal.woff2", variable: "--font-inter", weight: "100 900", display: "swap" })
export const mono = localFont({ src: "./fonts/geist-mono-latin-wght-normal.woff2", variable: "--font-mono-face", weight: "100 900", display: "swap" })
export const serif = localFont({ src: "./fonts/eb-garamond-latin-wght-normal.woff2", variable: "--font-serif-face", weight: "400 800", display: "swap" })
