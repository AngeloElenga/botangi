import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { cn } from '@/lib/utils'

export function EstablishmentLogo({
  name,
  logoUrl,
  className,
}: {
  name: string
  logoUrl?: string | null
  className?: string
}) {
  const shortName = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .map((part) => part[0]?.toUpperCase())
    .join('') || 'É'

  return (
    <Avatar className={cn('size-10 rounded-md bg-white', className)}>
      {logoUrl && <AvatarImage src={logoUrl} alt="" className="rounded-md bg-white object-contain p-0.5" />}
      <AvatarFallback className="rounded-md bg-muted font-semibold">{shortName}</AvatarFallback>
    </Avatar>
  )
}
