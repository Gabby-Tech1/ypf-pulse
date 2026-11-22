/** Error from the API (or the mock), carrying the backend's status and code. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message)
    this.name = "ApiError"
  }
}

export const isStepUpError = (e: unknown) => e instanceof ApiError && (e.code === "STEP_UP_REQUIRED" || e.code === "PIN_REQUIRED" || e.code === "PIN_NOT_SET" || e.code === "STEP_UP_CANCELLED")
export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Please try again.")
