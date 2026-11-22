/** Demo accounts for YPF Pulse: the technical team, two board members, and one staff member with no Pulse role. */
import type { Role } from "../types"

export interface DemoUser {
  constituentId: string
  fullName: string
  email: string
  title: string
  roles: Role[]
}

export const DEMO_PASSWORD = "demo1234"
export const DEMO_MFA_CODE = "123456"
export const DEMO_RECOVERY_CODE = "7KQ2-9XWP"

export const DEMO_USERS: DemoUser[] = [
  { constituentId: "u-yawb", fullName: "Yaw Boakye", email: "yaw.boakye@ypfafrica.org", title: "Head of Engineering (security & ops lead)", roles: ["pulse.lead", "pulse.responder"] },
  { constituentId: "u-efe", fullName: "Efe Agyemang", email: "efe.agyemang@ypfafrica.org", title: "Security Analyst", roles: ["pulse.analyst", "pulse.responder"] },
  { constituentId: "u-kojoa", fullName: "Kojo Antwi", email: "kojo.antwi@ypfafrica.org", title: "Software Engineer (backend)", roles: ["pulse.engineer", "pulse.responder"] },
  { constituentId: "u-adwoa", fullName: "Adwoa Sarpong", email: "adwoa.sarpong@ypfafrica.org", title: "Software Engineer (frontend)", roles: ["pulse.engineer"] },
  { constituentId: "u-nana", fullName: "Nana Akua Addo", email: "nana.addo@ypfafrica.org", title: "Executive Director", roles: ["pulse.board_viewer"] },
  { constituentId: "u-samuel", fullName: "Samuel Ofori", email: "samuel.ofori@ypfafrica.org", title: "Management Board", roles: ["pulse.board_viewer"] },
  // Staff without a Pulse role: Pulse turns them away (each team works in its own app).
  { constituentId: "u-ama", fullName: "Ama Mensah", email: "ama.mensah@ypfafrica.org", title: "Accountant (uses YPF Finance)", roles: [] },
]

export const nameOf = (id: string | null | undefined) => DEMO_USERS.find((u) => u.constituentId === id)?.fullName ?? (id === "system" ? "Pulse (automatic)" : id ? "Someone" : "System")
export const firstName = (id: string | null | undefined) => nameOf(id).split(" ")[0]
