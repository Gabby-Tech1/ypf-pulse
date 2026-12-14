/**
 * The app's single data source. Screens import from here only.
 * NEXT_PUBLIC_DATA_SOURCE=mock (the default for now) uses the in-browser mock;
 * the real ypf-backend (`/api/v1/pulse`, `/api/v1/core`) implements the same functions.
 */
import { mockAuth } from "./mock/core"
import { mockPulse, onMockChange, resetMockData } from "./mock/pulse"
import { createApiAuth } from "./platform/api-auth"
import { createApiPulse } from "./api/pulse-api"
import { runAdminApi } from "./api/pulse/runAdmin"
import type { Role } from "./types"

// A production build uses the real backend unless told otherwise, so a missing setting never serves demo data.
export const DATA_SOURCE = process.env.NEXT_PUBLIC_DATA_SOURCE ?? (process.env.NODE_ENV === "production" ? "api" : "mock")
/**
 * Sign-in: the real backend when NEXT_PUBLIC_DATA_SOURCE=api (shared login
 * across YPF apps, two-step sign-in), the demo otherwise. The rest of the
 * app's data still comes from the demo until it is wired to the backend.
 */
const apiAuth = createApiAuth<Role>("pulse", "Pulse", "pin")
export const auth: typeof mockAuth & Partial<Pick<typeof apiAuth, "enrollMfa" | "confirmMfa">> =
  DATA_SOURCE === "api" ? (apiAuth as unknown as typeof mockAuth & typeof apiAuth) : mockAuth
/** Pulse data: the real backend in API mode (area by area; the rest says it isn't connected yet), the demo otherwise. */
export const pulse = DATA_SOURCE === "api" ? createApiPulse(mockPulse) : mockPulse
/** Screens with no demo equivalent (registering services, check-in jobs, CI deploy hooks): API mode only, null in the demo. */
export const runAdmin = DATA_SOURCE === "api" ? runAdminApi : null
export { onMockChange, resetMockData }
