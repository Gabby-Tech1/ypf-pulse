/**
 * The app's single data source. Screens import from here only.
 * NEXT_PUBLIC_DATA_SOURCE=mock (the default for now) uses the in-browser mock;
 * the real ypf-backend (`/api/v1/pulse`, `/api/v1/core`) implements the same functions.
 */
import { mockAuth } from "./mock/core"
import { mockPulse, onMockChange, resetMockData } from "./mock/pulse"

export const DATA_SOURCE = process.env.NEXT_PUBLIC_DATA_SOURCE ?? "mock"
export const auth = mockAuth
export const pulse = mockPulse
export { onMockChange, resetMockData }
