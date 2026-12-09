'use client'

import useSWR from 'swr'
import { PageHeader, Section } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { Status } from '@/components/common/status-badge'
import { pedagogyService } from '@/features/pedagogy/service'
import { financeService } from '@/features/finance/service'
import { useSchool } from '@/lib/hooks/use-school'
import { formatMoney } from '@/lib/utils/format'

export default function SettingsPage() {
  const { schoolId, school } = useSchool()
  const periods = useSWR(schoolId ? ['periods', schoolId] : null, () => pedagogyService.periods(schoolId))
  const subjects = useSWR(schoolId ? ['subjects', schoolId] : null, () => pedagogyService.subjects(schoolId))
  const categories = useSWR(schoolId ? ['expense-categories', schoolId] : null, () => financeService.expenseCategories(schoolId))

  return (
    <RequirePermission permission="settings.manage">
      <PageHeader title="Paramètres" description="Configuration de l'établissement, de l'année scolaire et des référentiels." />
      {school && (
        <Section title="Établissement">
          <dl className="grid gap-4 text-sm sm:grid-cols-3">
            {[
              ['Nom', school.name], ['Code', school.code], ['Directeur', school.directorName],
              ['Ville / commune', `${school.city}, ${school.commune}`], ['Adresse', school.address], ['Téléphone', school.phone],
            ].map(([k, v]) => <div key={k} className="flex flex-col gap-1"><dt className="text-xs uppercase tracking-wide text-muted-foreground">{k}</dt><dd>{v}</dd></div>)}
          </dl>
        </Section>
      )}
      <div className="grid gap-6 lg:grid-cols-3">
        <Section title="Périodes">
          <ul className="flex flex-col divide-y text-sm">{periods.data?.map((p) => <li key={p.id} className="flex items-center justify-between py-2">{p.label}<Status value={p.status} /></li>)}</ul>
        </Section>
        <Section title="Cours">
          <ul className="flex flex-col divide-y text-sm">{subjects.data?.map((s) => <li key={s.id} className="flex items-center justify-between py-2">{s.name}<span className="font-mono text-xs text-muted-foreground">{s.code}</span></li>)}</ul>
        </Section>
        <Section title="Budgets de dépenses">
          <ul className="flex flex-col divide-y text-sm">{categories.data?.map((c) => <li key={c.id} className="flex items-center justify-between py-2">{c.label}<span className="font-mono text-xs">{formatMoney(c.monthlyBudget)}/mois</span></li>)}</ul>
        </Section>
      </div>
    </RequirePermission>
  )
}
