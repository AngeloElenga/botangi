import { cn } from '@/lib/utils'
import type { Tone } from './status-badge'

const ACCENT: Record<Tone, string> = {
  neutral: 'text-muted-foreground bg-muted',
  primary: 'text-primary bg-primary/10',
  success: 'text-success bg-success/12',
  warning: 'text-warning-foreground bg-warning/20 dark:text-warning',
  danger: 'text-destructive bg-destructive/10',
  info: 'text-info bg-info/12',
}

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'primary',
  className,
}: {
  label: string
  value: React.ReactNode
  hint?: React.ReactNode
  icon?: React.ComponentType<{ className?: string }>
  tone?: Tone
  className?: string
}) {
  return (
    <div className={cn('flex flex-col gap-3 rounded-xl border bg-card p-4 text-card-foreground', className)}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{label}</p>
        {Icon && (
          <span className={cn('flex size-8 items-center justify-center rounded-lg', ACCENT[tone])}>
            <Icon className="size-4" />
          </span>
        )}
      </div>
      <p className="font-mono text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
      {hint && <p className="text-xs leading-relaxed text-muted-foreground">{hint}</p>}
    </div>
  )
}

export function StatGrid({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('grid grid-cols-2 gap-3 lg:grid-cols-4', className)}>{children}</div>
}
