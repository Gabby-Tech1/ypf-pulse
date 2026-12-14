/**
 * YPF Pulse over the real ypf-backend (`/api/v1/pulse`, `/api/v1/core`), used when
 * NEXT_PUBLIC_DATA_SOURCE=api. Same functions as the demo (lib/mock/pulse.ts), so screens
 * don't change. One file per area in ./pulse.
 *
 * A function that is not wired throws NOT_CONNECTED in API mode, so a screen shows a clear
 * message instead of mixing real findings with demo data.
 */
import { ApiError } from "../api-error"
import type { mockPulse } from "../mock/pulse"
import { runApi } from "./pulse/run"
import { securityApi } from "./pulse/security"
import { respondApi } from "./pulse/respond"

export type Pulse = typeof mockPulse

const wired: Partial<Pulse> = { ...runApi, ...securityApi, ...respondApi }

const notConnected = (name: string) => async () => {
  throw new ApiError(`This part of YPF Pulse isn't connected to the live system yet (${name}).`, 501, "NOT_CONNECTED")
}

/** The demo's functions, with the wired ones replaced and the rest refusing with NOT_CONNECTED. */
export function createApiPulse(demo: Pulse): Pulse {
  const out: Record<string, unknown> = {}
  for (const key of Object.keys(demo) as (keyof Pulse)[]) out[key] = wired[key] ?? notConnected(String(key))
  return out as Pulse
}
