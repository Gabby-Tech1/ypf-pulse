/** YPF Pulse API mode: security. */
import type { Pulse } from "../pulse-api"
import { exposureApi } from "./exposure"
import { defenceApi } from "./defence"

export const securityApi: Partial<Pulse> = { ...exposureApi, ...defenceApi }
