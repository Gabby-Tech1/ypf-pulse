/**
 * People's names in API mode. The backend returns ids (constituent uuids) plus a `people` map with names
 * where it can; screens call `nameOf(id)` (lib/mock/seed.ts), which looks here first. Any area's API layer
 * can call `rememberNames` with what it learns.
 */
const names = new Map<string, string>()

export const rememberNames = (people: Record<string, string> | null | undefined): void => {
  for (const [id, name] of Object.entries(people ?? {})) if (id && name) names.set(id, name)
}
export const rememberedName = (id: string | null | undefined): string | undefined => (id ? names.get(id) : undefined)
