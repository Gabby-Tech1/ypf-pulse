/**
 * HTTP to ypf-backend for YPF Pulse's API mode: the session cookie, the
 * { success, data, message } envelope, errors as ApiError and an
 * Idempotency-Key on every write. When the backend asks for the approval PIN
 * (PIN_REQUIRED, or PIN_NOT_SET for someone without one), the PIN pad opens
 * and the request is sent once more (screens may also wrap it in useStepUp()).
 */
import { ApiError, isStepUpError } from "../api-error"
import { confirmStepUp } from "../step-up-bridge"

export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1").replace(/\/$/, "")

export type Query = Record<string, string | number | boolean | undefined | null>
type Base = "pulse" | "pulse-public" | "core"
type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE"

function urlFor(path: string, base: Base, query?: Query) {
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined && v !== null && v !== "") qs.set(k, String(v))
  return `${API_URL}/${base}${path}${qs.size ? `?${qs}` : ""}`
}

/** Runs a request; if the backend wants the approval PIN, the pad opens and the request is sent once more. */
async function withPin<T>(attempt: () => Promise<T>): Promise<T> {
  try {
    return await attempt()
  } catch (e) {
    if (!isStepUpError(e) || (e as ApiError).code === "STEP_UP_CANCELLED" || !(await confirmStepUp((e as ApiError).code))) throw e
    return attempt()
  }
}

export const call = <T>(method: Method, path: string, opts: { query?: Query; body?: unknown; base?: Base } = {}): Promise<T> => withPin(() => send<T>(method, path, opts))

async function send<T>(method: Method, path: string, opts: { query?: Query; body?: unknown; base?: Base }): Promise<T> {
  let res: Response
  try {
    res = await fetch(urlFor(path, opts.base ?? "pulse", opts.query), {
      method,
      credentials: "include",
      headers: {
        Accept: "application/json",
        ...(method === "GET" ? {} : { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() }),
      },
      body: method === "GET" ? undefined : JSON.stringify(opts.body ?? {}),
    })
  } catch {
    throw new ApiError("Can't reach YPF right now. Check your connection and try again.", 0, "NETWORK")
  }
  const json = (await res.json().catch(() => null)) as { data?: T; message?: string; code?: string } | null
  if (!res.ok) throw new ApiError(json?.message ?? (res.status === 401 ? "Please sign in." : `Request failed (${res.status})`), res.status, json?.code)
  return json?.data as T
}

export const get = <T>(path: string, query?: Query, base?: Base) => call<T>("GET", path, { query, base })
export const post = <T>(path: string, body?: unknown, base?: Base) => call<T>("POST", path, { body, base })
export const put = <T>(path: string, body?: unknown, base?: Base) => call<T>("PUT", path, { body, base })
export const patch = <T>(path: string, body?: unknown, base?: Base) => call<T>("PATCH", path, { body, base })

/** Sends one file as multipart ("file" field). */
export async function upload<T>(path: string, file: File, base: Base = "pulse", fields: Record<string, string> = {}): Promise<T> {
  const form = new FormData()
  for (const [k, v] of Object.entries(fields)) form.append(k, v)
  form.append("file", file)
  let res: Response
  try {
    res = await fetch(urlFor(path, base), { method: "POST", credentials: "include", headers: { Accept: "application/json", "Idempotency-Key": crypto.randomUUID() }, body: form })
  } catch {
    throw new ApiError("Can't reach YPF right now. Check your connection and try again.", 0, "NETWORK")
  }
  const json = (await res.json().catch(() => null)) as { data?: T; message?: string; code?: string } | null
  if (!res.ok) throw new ApiError(json?.message ?? `Upload failed (${res.status})`, res.status, json?.code)
  return json?.data as T
}
/** Sends a prepared multipart form (several files, or a JSON `meta` field beside the file). */
export async function uploadForm<T>(path: string, form: FormData, base: Base = "pulse"): Promise<T> {
  let res: Response
  try {
    res = await fetch(urlFor(path, base), { method: "POST", credentials: "include", headers: { Accept: "application/json", "Idempotency-Key": crypto.randomUUID() }, body: form })
  } catch {
    throw new ApiError("Can't reach YPF right now. Check your connection and try again.", 0, "NETWORK")
  }
  const json = (await res.json().catch(() => null)) as { data?: T; message?: string; code?: string } | null
  if (!res.ok) throw new ApiError(json?.message ?? `Upload failed (${res.status})`, res.status, json?.code)
  return json?.data as T
}
export const del = <T>(path: string, body?: unknown, base?: Base) => call<T>("DELETE", path, { body, base })

/**
 * What `crossOrigin` an <img>, <audio> or <video> needs so the canvas can read it: files from YPF's own backend need the
 * session cookie ("use-credentials"); anything else (the demo's pictures, static music) is loaded anonymously.
 */
export const crossOriginFor = (src: string): "anonymous" | "use-credentials" => (src.startsWith(API_URL) ? "use-credentials" : "anonymous")

/** Where a stored file opens in the browser (the session cookie authorises it). */
export const fileUrl = (path: string, base: Base = "pulse") => `${API_URL}/${base}${path}`
