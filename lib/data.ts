/**
 * The app's single data source. Screens import from here only.
 * NEXT_PUBLIC_DATA_SOURCE=mock (the default for now) uses the in-browser mock;
 * the real ypf-backend (`/api/v1/pulse`, `/api/v1/core`) implements the same functions.
 */
import { mockAuth } from "./mock/core"
import { mockPulse, onMockChange, resetMockData } from "./mock/pulse"
import { createApiAuth } from "./platform/api-auth"
import type { Role } from "./types"

export const DATA_SOURCE = process.env.NEXT_PUBLIC_DATA_SOURCE ?? "mock"
/**
 * Sign-in: the real backend when NEXT_PUBLIC_DATA_SOURCE=api (shared login
 * across YPF apps, two-step sign-in), the demo otherwise. The rest of the
 * app's data still comes from the demo until it is wired to the backend.
 */
const apiAuth = createApiAuth<Role>("pulse", "Pulse")
export const auth: typeof mockAuth & Partial<Pick<typeof apiAuth, "enrollMfa" | "confirmMfa">> =
  DATA_SOURCE === "api" ? (apiAuth as unknown as typeof mockAuth & typeof apiAuth) : mockAuth
export const pulse = mockPulse
export { onMockChange, resetMockData }
