/**
 * Lets the request layer ask for a fresh authenticator code without knowing
 * about React. StepUpProvider registers how to open the pad; when the backend
 * answers PIN_REQUIRED (or STEP_UP_REQUIRED), the request waits for the PIN
 * (or code) and is sent again.
 */
/** Gets the refusal's code (PIN_REQUIRED, PIN_NOT_SET, STEP_UP_REQUIRED). */
type Ask = (code: string | undefined) => Promise<void>
let ask: Ask | null = null

export function registerStepUp(fn: Ask | null) {
  ask = fn
}

/** Opens the pad; resolves once confirmed, rejects if cancelled. False when no pad is mounted. */
export async function confirmStepUp(code?: string): Promise<boolean> {
  if (!ask) return false
  await ask(code)
  return true
}
