'use client'

import useSWR from 'swr'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { CircleDollarSign, GraduationCap, School, UserCheck } from 'lucide-react'
import { PageHeader, Section } from '@/components/layout/page-header'
import { StatCard, StatGrid } from '@/components/common/stat-card'
import { RequirePermission } from '@/components/layout/app-shell'
import { EmptyState, LoadingBlock, ErrorState } from '@/components/common/states'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { SchoolsTable } from '@/components/tenancy/schools-table'
import { tenancyService } from '@/features/tenancy/service'
import { useAuth } from '@/lib/auth/auth-context'
import { formatMoney, formatNumber, formatPercent } from '@/lib/utils/format'

const chartConfig = {
  collected: { label: 'Encaissé', color: 'var(--chart-1)' },
  outstanding: { label: 'Reste à percevoir', color: 'var(--chart-4)' },
} satisfies ChartConfig

export default function OrganizationDashboard() {
  const { activeOrganization, can } = useAuth()
  const orgId = activeOrganization?.id
  const { data, error, isLoading, mutate } = useSWR(orgId ? ['schools', orgId] : null, () => tenancyService.schoolsWithMetrics(orgId))

  if (!activeOrganization) return <EmptyState title="Aucune organisation" description="Votre compte n'est rattaché à aucune organisation." />

  const schools = data ?? []
  const sum = (f: (m: (typeof schools)[number]['metrics']) => number) => schools.reduce((s, x) => s + f(x.metrics), 0)
  const students = sum((m) => m.students)
  const collected = sum((m) => m.collected)
  const expected = sum((m) => m.expected)
  const attendance = schools.length ? sum((m) => m.attendanceRate) / schools.length : 0

  return (
    <RequirePermission permission="org.dashboard">
      <PageHeader title={activeOrganization.name} description="Consolidation de vos établissements : effectifs, présences et recouvrement des frais scolaires." />
      {error ? <ErrorState error={error} onRetry={mutate} /> : isLoading ? <LoadingBlock rows={3} /> : (
        <>
          <StatGrid>
            <StatCard label="Établissements" value={schools.length} icon={School} />
            <StatCard label="Élèves actifs" value={formatNumber(students)} icon={GraduationCap} tone="info" />
            <StatCard label="Présence moyenne du jour" value={formatPercent(attendance)} icon={UserCheck} tone="success" />
            <StatCard label="Frais encaissés" value={formatMoney(collected)} icon={CircleDollarSign} tone="warning" hint={`sur ${formatMoney(expected)} attendus`} />
          </StatGrid>
          <Section title="Recouvrement par établissement" description="Montants des frais scolaires de l'année en cours (USD).">
            <ChartContainer config={chartConfig} className="h-72 w-full">
              <BarChart data={schools.map((s) => ({ name: s.shortName, collected: s.metrics.collected, outstanding: Math.max(0, s.metrics.expected - s.metrics.collected) }))}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="name" tickLine={false} axisLine={false} />
                <YAxis tickLine={false} axisLine={false} width={60} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar dataKey="collected" stackId="a" fill="var(--color-collected)" radius={[0, 0, 4, 4]} />
                <Bar dataKey="outstanding" stackId="a" fill="var(--color-outstanding)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ChartContainer>
          </Section>
        </>
      )}
      <Section title="Comparaison des établissements">
        <SchoolsTable organizationId={orgId} canManage={can('org.schools.manage')} canSuspend={false} />
      </Section>
    </RequirePermission>
  )
}
