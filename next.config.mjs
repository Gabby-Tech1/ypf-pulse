/**
 * YPF Finance handles money, so the browser gets strict headers: no framing
 * (clickjacking on approve/release buttons), no referrer leakage, no
 * sniffing. The API is a separate origin (api.ypfafrica.org) called with
 * the shared HttpOnly session cookie.
 */
const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1"
const apiOrigin = new URL(api).origin

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "no-referrer" },
  // Camera and location for clock-in selfies (this app only); nothing else.
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(self), payment=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      `connect-src 'self' ${apiOrigin}`,
      "img-src 'self' data: blob: https:",
      "style-src 'self' 'unsafe-inline'",
      // Next.js needs inline bootstrap scripts; dev also needs eval for fast refresh.
      `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
      "font-src 'self' data:",
      "frame-ancestors 'none'",
      "form-action 'self'",
      "base-uri 'self'",
      "object-src 'none'",
    ].join("; "),
  },
]

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  // Lets a second dev server run beside the first (separate build folder).
  distDir: process.env.NEXT_DIST_DIR || ".next",
  images: { unoptimized: true },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }]
  },
}

export default nextConfig
