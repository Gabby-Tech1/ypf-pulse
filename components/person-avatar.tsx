"use client"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { usePersonPhoto } from "@/lib/people-photos"
import { cn } from "@/lib/utils"

const SIZES = {
  xs: "size-5 text-[9px]",
  sm: "size-7 text-[10px]",
  md: "size-9 text-xs",
  lg: "size-12 text-sm",
} as const

export type PersonAvatarSize = keyof typeof SIZES

/** "Ama Mensah" -> "AM". Never empty-throws. */
export function initialsOf(name?: string | null): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean)
  return parts.slice(0, 2).map((p) => p[0]!.toUpperCase()).join("") || "?"
}

/**
 * A person's photo with an initials fallback. The size is fixed, so nothing
 * moves when the photo arrives. Pass `id` (the constituent id) to look the
 * photo up, or `photoUrl` when the record already carries one.
 * Keep this file identical in every YPF app.
 */
export function PersonAvatar({
  id,
  name,
  photoUrl,
  size = "sm",
  hue,
  className,
}: {
  id?: string | null
  name?: string | null
  photoUrl?: string | null
  size?: PersonAvatarSize
  /** Colours the initials fallback (0-359) instead of the default tint. */
  hue?: number
  className?: string
}) {
  const looked = usePersonPhoto(photoUrl ? null : id)
  const src = photoUrl || looked
  return (
    <Avatar className={cn(SIZES[size], className)} aria-hidden>
      {src && <AvatarImage src={src} alt="" />}
      <AvatarFallback
        className={cn("font-semibold", hue === undefined ? "bg-primary/10 text-primary" : "text-white")}
        style={hue === undefined ? undefined : { background: `oklch(0.55 0.13 ${hue})` }}
      >
        {initialsOf(name)}
      </AvatarFallback>
    </Avatar>
  )
}

/** Avatar followed by the name, for table cells and list rows. */
export function PersonName({
  id,
  name,
  photoUrl,
  size = "xs",
  className,
}: {
  id?: string | null
  name: string
  photoUrl?: string | null
  size?: PersonAvatarSize
  className?: string
}) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5", className)}>
      <PersonAvatar id={id} name={name} photoUrl={photoUrl} size={size} />
      <span className="truncate">{name}</span>
    </span>
  )
}
