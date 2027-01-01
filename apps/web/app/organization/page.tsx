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
import { apiClient } from '@/lib/api/client'
import { IS_DEMO } from '@/lib/config/env'
import { useAuth } from '@/lib/auth/auth-context'
import { formatMoney, formatNumber, formatPercent } from '@/lib/utils/format'

type CurrencyTotals = { expected: number; collected: number; outstanding: number }
type DashboardPayload = {
  establishments_count: number
  students: number
  attendance: { present: number; expected: number; rate: number | null }
  finance: { USD: CurrencyTotals; CDF: CurrencyTotals } | null
  establishments: Array<{
    id: string
    name: string
    students: number
    attendance: { present: number; expected: number; rate: number | null }
    finance: { USD: CurrencyTotals; CDF: CurrencyTotals } | null
  }>
}

type RecoveryRow = { name: string; collected: number; outstanding: number }
const chartConfig = {
  collected: { label: 'Encaissé', color: 'var(--chart-1)' },
  outstanding: { label: 'Reste à percevoir', color: 'var(--chart-4)' },
} satisfies ChartConfig

async function getOrganizationDashboard(organizationId: string): Promise<DashboardPayload> {
  if (IS_DEMO) {
    const schools = await tenancyService.schoolsWithMetrics(organizationId)
    const finance = {
      USD: { expected: 0, collected: 0, outstanding: 0 },
      CDF: { expected: 0, collected: 0, outstanding: 0 },
    }
    for (const school of schools) {
      finance.USD.expected += school.metrics.expected
      finance.USD.collected += school.metrics.collected
      finance.USD.outstanding += school.metrics.outstanding
    }
    const students = schools.reduce((sum, school) => sum + school.metrics.students, 0)
    const attendanceValues = schools.filter((school) => Number.isFinite(school.metrics.attendanceRate))
    const attendanceRate = attendanceValues.length
      ? attendanceValues.reduce((sum, school) => sum + school.metrics.attendanceRate, 0) / attendanceValues.length
      : null
    return {
      establishments_count: schools.length,
      students,
      attendance: { present: 0, expected: 0, rate: attendanceRate },
      finance,
      establishments: schools.map((school) => ({
        id: school.id,
        name: school.shortName,
        students: school.metrics.students,
        attendance: { present: 0, expected: 0, rate: school.metrics.attendanceRate },
        finance: {
          USD: { expected: school.metrics.expected, collected: school.metrics.collected, outstanding: school.metrics.outstanding },
          CDF: { expected: 0, collected: 0, outstanding: 0 },
        },
      })),
    }
  }

  const response = await apiClient.get<{ data: DashboardPayload }>(`/v1/organizations/${organizationId}/dashboard`)
  return response.data
}

export default function OrganizationDashboard() {
  const { activeOrganization, can } = useAuth()
  const orgId = activeOrganization?.id
  const { data, error, isLoading, mutate } = useSWR(orgId ? ['organization-dashboard', orgId] : null, () => getOrganizationDashboard(orgId!))

  if (!activeOrganization) return <EmptyState title="Aucune organisation" description="Votre compte n'est rattaché à aucune organisation." />

  return (
    <RequirePermission permission="org.dashboard">
      <PageHeader title={activeOrganization.name} description="Indicateurs consolidés de vos établissements, avec suivi distinct des devises." />
      {error ? <ErrorState error={error} onRetry={mutate} /> : isLoading || !data ? <LoadingBlock rows={3} /> : (
        <>
          <StatGrid>
            <StatCard label="Établissements" value={formatNumber(data.establishments_count)} icon={School} />
            <StatCard label="Élèves actifs" value={formatNumber(data.students)} icon={GraduationCap} tone="info" />
            <StatCard label="Présence moyenne du jour" value={formatPercent(data.attendance.rate ?? Number.NaN)} icon={UserCheck} tone="success" />
            {can('finance.view') && data.finance && <StatCard label="Frais encaissés" value={<span className="flex flex-col gap-1 text-base"><span>{formatMoney(data.finance.USD.collected, 'USD')}</span><span>{formatMoney(data.finance.CDF.collected, 'CDF')}</span></span>} icon={CircleDollarSign} tone="warning" hint="USD et CDF sont suivis séparément" />}
          </StatGrid>
          {can('finance.view') && data.finance && (
            <div className="grid gap-6 xl:grid-cols-2">
              <RecoveryChart currency="USD" rows={data.establishments.map((school) => ({ name: school.name, collected: school.finance?.USD.collected ?? 0, outstanding: school.finance?.USD.outstanding ?? 0 }))} />
              <RecoveryChart currency="CDF" rows={data.establishments.map((school) => ({ name: school.name, collected: school.finance?.CDF.collected ?? 0, outstanding: school.finance?.CDF.outstanding ?? 0 }))} />
            </div>
          )}
        </>
      )}
      <Section title="Comparaison des établissements">
        <SchoolsTable organizationId={orgId} canManage={can('org.schools.manage')} canSuspend={false} />
      </Section>
    </RequirePermission>
  )
}

function RecoveryChart({ currency, rows }: { currency: 'USD' | 'CDF'; rows: RecoveryRow[] }) {
  return (
    <Section title={`Recouvrement ${currency}`} description={`Montants de l’année scolaire en ${currency}.`}>
      <ChartContainer config={chartConfig} className="h-72 w-full">
        <BarChart data={rows}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="name" tickLine={false} axisLine={false} />
          <YAxis tickLine={false} axisLine={false} width={60} />
          <ChartTooltip content={<ChartTooltipContent />} />
          <Bar dataKey="collected" stackId="a" fill="var(--color-collected)" radius={[0, 0, 4, 4]} />
          <Bar dataKey="outstanding" stackId="a" fill="var(--color-outstanding)" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ChartContainer>
    </Section>
  )
}
