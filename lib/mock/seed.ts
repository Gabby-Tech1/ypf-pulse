/** Demo accounts for YPF Pulse: the technical team, two board members, and one staff member with no Pulse role. */
import type { Role } from "../types"
import { rememberedName } from "../api/pulse/names"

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
  { constituentId: "u-samuel", fullName: "Samuel Ofori", email: "samuel.ofori@ypfafrica.org", title: "Board Chair (Management Board)", roles: ["core.board_member"] },
  // The UMS super admin: the monthly summary only, like the board.
  { constituentId: "u-abena", fullName: "Abena Darko", email: "abena.darko@ypfafrica.org", title: "UMS Super Admin", roles: ["core.oversight_admin"] },
  // Staff without a Pulse role: Pulse turns them away (each team works in its own app).
  { constituentId: "u-ama", fullName: "Ama Mensah", email: "ama.mensah@ypfafrica.org", title: "Accountant (uses YPF Finance)", roles: [] },
]

export const nameOf = (id: string | null | undefined) => rememberedName(id) ?? DEMO_USERS.find((u) => u.constituentId === id)?.fullName ?? (id === "system" ? "Pulse (automatic)" : id ? "Someone" : "System")
export const firstName = (id: string | null | undefined) => nameOf(id).split(" ")[0]

/**
 * Everyone with a YPF login, across every app (demo stand-in for the shared
 * core directory). Used to pick a person for actions like "sign out everywhere".
 */
export interface StaffEntry { id: string; name: string; email: string; title: string; apps: string[] }
export const STAFF_DIRECTORY: StaffEntry[] = [
  { id: "u-nana", name: "Nana Akua Addo", email: "nana.addo@ypfafrica.org", title: "Executive Director", apps: ["Finance", "People", "Pulse", "UMS"] },
  { id: "u-samuel", name: "Samuel Ofori", email: "samuel.ofori@ypfafrica.org", title: "Board Chair", apps: ["Finance", "People", "Studio", "Pulse"] },
  { id: "u-efua", name: "Efua Owusu", email: "efua.owusu@ypfafrica.org", title: "Finance Director", apps: ["Finance", "People"] },
  { id: "u-ama", name: "Ama Mensah", email: "ama.mensah@ypfafrica.org", title: "Accountant", apps: ["Finance"] },
  { id: "u-kwame", name: "Kwame Boateng", email: "kwame.boateng@ypfafrica.org", title: "Treasurer", apps: ["Finance"] },
  { id: "u-yaa", name: "Yaa Asantewaa", email: "yaa.asantewaa@ypfafrica.org", title: "Treasurer (board)", apps: ["Finance"] },
  { id: "u-kojo", name: "Kojo Asare", email: "kojo.asare@ypfafrica.org", title: "Projects Lead", apps: ["Finance", "People"] },
  { id: "u-akosua", name: "Akosua Frimpong", email: "akosua.frimpong@ypfafrica.org", title: "HR Manager, safeguarding lead", apps: ["People", "Studio"] },
  { id: "u-yaw", name: "Yaw Darko", email: "yaw.darko@ypfafrica.org", title: "HR Officer", apps: ["People"] },
  { id: "u-selasi", name: "Selasi Agbeko", email: "selasi.agbeko@ypfafrica.org", title: "Payroll Officer", apps: ["People"] },
  { id: "u-esi", name: "Esi Quaye", email: "esi.quaye@ypfafrica.org", title: "Programmes Officer", apps: ["People", "Studio"] },
  { id: "u-adjoa", name: "Adjoa Mensah", email: "adjoa.mensah@ypfafrica.org", title: "Head of Communications", apps: ["Studio"] },
  { id: "u-kofim", name: "Kofi Mensah", email: "kofi.mensah@ypfafrica.org", title: "Communications Officer", apps: ["Studio"] },
  { id: "u-grace", name: "Grace Nkrumah", email: "grace.nkrumah@ypfafrica.org", title: "NSS: Communications", apps: ["Studio"] },
  { id: "u-kwabena", name: "Kwabena Asiedu", email: "kwabena.a@example.com", title: "Volunteer designer, Cape Coast", apps: ["Studio"] },
  { id: "u-abena", name: "Abena Darko", email: "abena.darko@ypfafrica.org", title: "UMS Super Admin", apps: ["UMS", "Finance", "People", "Studio", "Pulse"] },
  { id: "u-kofi", name: "Kofi Adjei", email: "kofi.adjei@ypfafrica.org", title: "Board member (oversight)", apps: ["Finance", "People"] },
  ...DEMO_USERS.filter((u) => u.roles.length && !["u-nana", "u-samuel", "u-abena"].includes(u.constituentId)).map((u) => ({ id: u.constituentId, name: u.fullName, email: u.email, title: u.title, apps: ["Pulse"] })),
]
