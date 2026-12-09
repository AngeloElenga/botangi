import { cn } from '@/lib/utils'

export type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'primary'

const TONES: Record<Tone, string> = {
  neutral: 'bg-muted text-muted-foreground border-border',
  success: 'bg-success/12 text-success border-success/25',
  warning: 'bg-warning/18 text-warning-foreground border-warning/40 dark:text-warning',
  danger: 'bg-destructive/10 text-destructive border-destructive/25',
  info: 'bg-info/12 text-info border-info/25',
  primary: 'bg-primary/10 text-primary border-primary/25',
}

export function StatusBadge({ tone = 'neutral', children, className }: { tone?: Tone; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex h-6 shrink-0 items-center gap-1.5 rounded-md border px-2 text-xs font-medium whitespace-nowrap', TONES[tone], className)}>
      <span aria-hidden className="size-1.5 rounded-full bg-current opacity-80" />
      {children}
    </span>
  )
}

/** Central label/tone dictionary for every status displayed in the app */
export const STATUS: Record<string, { label: string; tone: Tone }> = {
  // generic
  actif: { label: 'Actif', tone: 'success' },
  active: { label: 'Active', tone: 'success' },
  suspendu: { label: 'Suspendu', tone: 'warning' },
  suspendue: { label: 'Suspendue', tone: 'warning' },
  transfere: { label: 'Transféré', tone: 'info' },
  radie: { label: 'Radié', tone: 'danger' },
  conge: { label: 'En congé', tone: 'info' },
  parti: { label: 'Parti', tone: 'neutral' },
  desactive: { label: 'Désactivé', tone: 'neutral' },
  // attendance
  present: { label: 'Présent', tone: 'success' },
  absent: { label: 'Absent', tone: 'danger' },
  retard: { label: 'En retard', tone: 'warning' },
  depart_anticipe: { label: 'Départ anticipé', tone: 'info' },
  permission: { label: 'Permission', tone: 'info' },
  tenue: { label: 'Séance tenue', tone: 'success' },
  non_renseignee: { label: 'Non renseignée', tone: 'neutral' },
  aucune: { label: 'Non justifiée', tone: 'neutral' },
  en_attente: { label: 'En attente', tone: 'warning' },
  acceptee: { label: 'Acceptée', tone: 'success' },
  rejetee: { label: 'Rejetée', tone: 'danger' },
  // pedagogy
  brouillon: { label: 'Brouillon', tone: 'neutral' },
  validee: { label: 'Validée', tone: 'success' },
  ouverte: { label: 'Ouverte', tone: 'success' },
  cloturee: { label: 'Clôturée', tone: 'neutral' },
  en_cours: { label: 'En cours', tone: 'primary' },
  planifiee: { label: 'Planifiée', tone: 'info' },
  // finance
  approuvee: { label: 'Approuvée', tone: 'info' },
  partiellement_payee: { label: 'Partiellement payée', tone: 'warning' },
  payee: { label: 'Payée', tone: 'success' },
  annulee: { label: 'Annulée', tone: 'neutral' },
  valide: { label: 'Validé', tone: 'success' },
  annule: { label: 'Annulé', tone: 'neutral' },
  fermee: { label: 'Fermée', tone: 'neutral' },
  emise: { label: 'Émise', tone: 'info' },
  en_retard: { label: 'En retard', tone: 'danger' },
  essai: { label: 'Essai', tone: 'info' },
  expire: { label: 'Expiré', tone: 'danger' },
  solde: { label: 'Soldé', tone: 'success' },
  partiel: { label: 'Partiel', tone: 'warning' },
  impaye: { label: 'Impayé', tone: 'danger' },
}

export function Status({ value }: { value: string }) {
  const s = STATUS[value] ?? { label: value, tone: 'neutral' as Tone }
  return <StatusBadge tone={s.tone}>{s.label}</StatusBadge>
}
