/** Plain-language labels shared by screens and the mock. */
import type { Action } from "./types"

export const ACTION_LABEL: Record<Action["kind"], string> = {
  ip_block: "Address blocked",
  signin_throttle: "Sign-in slowed",
  session_stepup: "Session asked to re-confirm",
  revoke_sessions: "All sessions signed out",
  revoke_device: "Device signed out",
  disable_account: "Account disabled",
  payouts_freeze: "Finance payouts frozen",
  maintenance: "App put in maintenance",
}
