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
/** The backend's refusals for a missing grant read as a plain sentence, not a code. */
const NO_ACCESS = new Set(["NO_GRANT", "DENIED", "FORBIDDEN"])
export const errorMessage = (e: unknown) => {
  if (e instanceof ApiError && e.status === 403 && (!e.code || NO_ACCESS.has(e.code))) return "You don't have access to this. If you need it, ask the technical lead."
  return e instanceof Error ? e.message : "Something went wrong. Please try again."
}
