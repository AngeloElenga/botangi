'use client'

import Link from 'next/link'
import useSWR from 'swr'
import { ChevronRight, Users } from 'lucide-react'
import { PageHeader } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/common/states'
import { parentService } from '@/features/parent/service'
import { useAuth } from '@/lib/auth/auth-context'
import { formatMoney, formatPercent } from '@/lib/utils/format'

export default function ParentHome() {
  const { session } = useAuth()
  const guardianId = session?.guardianId ?? ''
  const { data, error, mutate } = useSWR(guardianId ? ['parent-children', guardianId] : null, () => parentService.children(guardianId))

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
                  <div className="flex flex-col"><span className="text-lg font-semibold">{c.name}</span><span className="text-sm text-muted-foreground">{c.className} · {c.schoolName}</span></div>
                  <ChevronRight className="size-5 text-muted-foreground group-hover:text-primary" aria-hidden />
                </div>
                <dl className="grid grid-cols-3 gap-3 text-sm">
                  <div><dt className="text-xs text-muted-foreground">Présence</dt><dd className="font-mono font-semibold">{formatPercent(c.attendanceRate)}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Moyenne</dt><dd className="font-mono font-semibold">{c.latestAverage === null ? '—' : formatPercent(c.latestAverage)}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Reste à payer</dt><dd className={`font-mono font-semibold ${c.balance > 0 ? 'text-destructive' : 'text-success'}`}>{formatMoney(c.balance)}</dd></div>
                </dl>
                {c.absences > 0 && <p className="text-xs text-muted-foreground">{c.absences} absence(s) et {c.lates} retard(s) sur la période.</p>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </RequirePermission>
  )
}
