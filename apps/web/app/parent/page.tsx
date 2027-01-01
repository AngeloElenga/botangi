'use client'

import Link from 'next/link'
import useSWR from 'swr'
import { ChevronRight, Megaphone, Users } from 'lucide-react'
import { PageHeader, Section } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/common/states'
import { parentService } from '@/features/parent/service'
import { useAuth } from '@/lib/auth/auth-context'
import { formatDateTime, formatMoney, formatPercent } from '@/lib/utils/format'
import { EstablishmentLogo } from '@/components/common/establishment-logo'

const CURRENCIES = ['USD', 'CDF'] as const

function balanceLabel(amounts: { USD: { due: number; paid: number; balance: number }; CDF: { due: number; paid: number; balance: number } }) {
  return CURRENCIES
    .filter((currency) => amounts[currency].due > 0 || amounts[currency].paid > 0)
    .map((currency) => formatMoney(amounts[currency].balance, currency))
    .join(' · ') || '—'
}

export default function ParentHome() {
  const { session } = useAuth()
  const guardianId = session?.guardianId ?? ''
  const { data, error, mutate } = useSWR(guardianId ? ['parent-children', guardianId] : null, () => parentService.children(guardianId))
  const { data: announcements, error: announcementsError, mutate: refreshAnnouncements } = useSWR(guardianId ? ['parent-announcements', guardianId] : null, () => parentService.announcements(guardianId))

  return (
    <RequirePermission permission="parent.portal">
      <PageHeader title={`Bonjour ${session?.user.name.split(' ')[0] ?? ''}`} description="Suivez la présence, les résultats et les frais de vos enfants, quel que soit leur établissement." />
      {error ? <ErrorState error={error} onRetry={mutate} /> : !data ? <LoadingBlock rows={3} /> : data.length === 0 ? (
        <EmptyState icon={Users} title="Aucun enfant associé" description="Demandez au secrétariat de l'école de lier votre numéro de téléphone à votre enfant." />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {data.map((c) => (
            <li key={c.studentId}>
              <Link href={`/parent/children/${c.studentId}`} className="group flex flex-col gap-4 rounded-lg border bg-card p-5 transition-colors hover:border-primary">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-3"><EstablishmentLogo name={c.schoolName} logoUrl={c.schoolLogoUrl} /><div className="flex min-w-0 flex-col"><span className="text-lg font-semibold">{c.name}</span><span className="truncate text-sm text-muted-foreground">{c.className} · {c.schoolName}</span></div></div>
                  <ChevronRight className="size-5 text-muted-foreground group-hover:text-primary" aria-hidden />
                </div>
                <dl className="grid grid-cols-3 gap-3 text-sm">
                  <div><dt className="text-xs text-muted-foreground">Présence</dt><dd className="font-mono font-semibold">{c.attendanceRate === null ? '—' : formatPercent(c.attendanceRate)}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Moyenne</dt><dd className="font-mono font-semibold">{c.latestAverage === null ? '—' : formatPercent(c.latestAverage)}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Reste à payer</dt><dd className={`font-mono font-semibold ${c.amounts.USD.balance > 0 || c.amounts.CDF.balance > 0 ? 'text-destructive' : 'text-success'}`}>{balanceLabel(c.amounts)}</dd></div>
                </dl>
                {c.absences > 0 && <p className="text-xs text-muted-foreground">{c.absences} absence(s) et {c.lates} retard(s) sur la période.</p>}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {guardianId && (
        <Section title="Communiqués des écoles" className="mt-6">
          {announcementsError ? <ErrorState error={announcementsError} onRetry={refreshAnnouncements} /> : !announcements ? <LoadingBlock rows={2} /> : announcements.items.length === 0 ? <EmptyState icon={Megaphone} title="Aucun communiqué" description="Les annonces des établissements associés à vos enfants apparaîtront ici." /> : (
            <div>
              <ul className="flex flex-col divide-y">
                {announcements.items.slice(0, 3).map((announcement) => (
                  <li key={announcement.id}>
                    <Link href={`/parent/announcements/${announcement.id}`} className="flex flex-col gap-1.5 py-3 hover:text-primary">
                      <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><EstablishmentLogo name={announcement.schoolName ?? 'Établissement'} logoUrl={announcement.schoolLogoUrl} className="size-8" /><h3 className="font-medium">{announcement.title}</h3></div><span className="flex items-center gap-2 text-xs text-muted-foreground">{!announcement.isRead && <span className="rounded-full bg-primary/10 px-2 py-0.5 font-medium text-primary">Nouveau</span>}{announcement.schoolName}</span></div>
                      <p className="line-clamp-2 text-sm leading-relaxed text-muted-foreground">{announcement.body}</p>
                      <span className="text-xs text-muted-foreground">{announcement.author} · {formatDateTime(announcement.publishedAt)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              <Link href="/parent/announcements" className="mt-3 inline-flex text-sm font-medium text-primary hover:underline">Voir tous les communiqués</Link>
            </div>
          )}
        </Section>
      )}
    </RequirePermission>
  )
}
