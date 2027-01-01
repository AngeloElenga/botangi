'use client'

import Link from 'next/link'
import useSWR from 'swr'
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { CircleDollarSign, ClipboardCheck, GraduationCap, Landmark, Receipt, UserCheck, Users } from 'lucide-react'
import { PageHeader, Section } from '@/components/layout/page-header'
import { StatCard, StatGrid } from '@/components/common/stat-card'
import { RequirePermission } from '@/components/layout/app-shell'
import { LoadingBlock, ErrorState } from '@/components/common/states'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { apiClient } from '@/lib/api/client'
import { schoolMetrics, type SchoolMetrics } from '@/lib/demo/metrics'
import { IS_DEMO } from '@/lib/config/env'
import { attendanceService } from '@/features/attendance/service'
import { useSchool } from '@/lib/hooks/use-school'
import { formatDate, formatShortDate, formatMoney, formatNumber, formatPercent } from '@/lib/utils/format'

type CurrencyAmounts = { expected: number; collected: number; outstanding: number }
type DashboardPayload = {
  students: number
  students_total: number
  girls: number
  staff: number
  staff_present: number
  staff_expected: number
  staff_absent: number
  classes_total: number
  classes_with_roll: number
  attendance: { present: number; absent: number; late: number; expected: number; rate: number | null }
  finance: { USD: CurrencyAmounts; CDF: CurrencyAmounts } | null
  expenses_pending: { count: number; USD: number; CDF: number } | null
  cash_balance: { USD: number; CDF: number } | null
  pending_justifications: number
  sessions_today: number
  sessions_missing: number
  sessions_teacher_absent: number
}

type DashboardMetrics = SchoolMetrics & {
  financeByCurrency: NonNullable<DashboardPayload['finance']> | null
  expensesPendingByCurrency: DashboardPayload['expenses_pending']
  cashBalanceByCurrency: DashboardPayload['cash_balance']
}

function demoDashboardMetrics(schoolId: string): DashboardMetrics {
  const metrics = schoolMetrics(schoolId)
  return {
    ...metrics,
    financeByCurrency: {
      USD: { expected: metrics.expected, collected: metrics.collected, outstanding: metrics.outstanding },
      CDF: { expected: 0, collected: 0, outstanding: 0 },
    },
    expensesPendingByCurrency: { count: metrics.expensesPendingCount, USD: metrics.expensesPendingAmount, CDF: 0 },
    cashBalanceByCurrency: { USD: metrics.cashBalance, CDF: 0 },
  }
}

async function getSchoolDashboard(schoolId: string): Promise<DashboardMetrics> {
  try {
    const response = await apiClient.get<{ data: DashboardPayload }>(`/v1/establishments/${schoolId}/dashboard`)
    const data = response.data
    const usd = data.finance?.USD ?? { expected: 0, collected: 0, outstanding: 0 }
    return {
      students: data.students,
      studentsTotal: data.students_total,
      girls: data.girls,
      staff: data.staff,
      teachers: 0,
      attendanceRate: data.attendance.rate ?? Number.NaN,
      absentToday: data.attendance.absent,
      lateToday: data.attendance.late,
      classesTotal: data.classes_total,
      classesWithRoll: data.classes_with_roll,
      staffPresent: data.staff_present,
      staffExpected: data.staff_expected,
      staffAbsent: data.staff_absent,
      expected: usd.expected,
      collected: usd.collected,
      collectionRate: usd.expected > 0 ? (usd.collected / usd.expected) * 100 : 0,
      outstanding: usd.outstanding,
      expensesPaid: 0,
      expensesPendingCount: data.expenses_pending?.count ?? 0,
      expensesPendingAmount: data.expenses_pending?.USD ?? 0,
      cashBalance: data.cash_balance?.USD ?? 0,
      pendingJustifications: data.pending_justifications,
      sessionsToday: data.sessions_today,
      sessionsMissing: data.sessions_missing,
      sessionsTeacherAbsent: data.sessions_teacher_absent,
      financeByCurrency: data.finance,
      expensesPendingByCurrency: data.expenses_pending ?? { count: 0, USD: 0, CDF: 0 },
      cashBalanceByCurrency: data.cash_balance ?? { USD: 0, CDF: 0 },
    }
  } catch (error) {
    if (!IS_DEMO) throw error
    return demoDashboardMetrics(schoolId)
  }
}

const trendConfig = {
  eleves: { label: 'Élèves', color: 'var(--chart-1)' },
  personnel: { label: 'Personnel', color: 'var(--chart-2)' },
} satisfies ChartConfig

export default function SchoolDashboard() {
  const { schoolId, school, can } = useSchool()
  const metrics = useSWR(schoolId ? ['metrics', schoolId] : null, () => getSchoolDashboard(schoolId!))
  const trend = useSWR(schoolId ? ['attendance-trend', schoolId] : null, () => attendanceService.trend(schoolId))
  const alerts = useSWR(schoolId ? ['attendance-alerts', schoolId] : null, () => attendanceService.alerts(schoolId))
  const m = metrics.data
  const finance = m?.financeByCurrency

  return (
    <RequirePermission permission="school.dashboard">
      <PageHeader title={school?.name ?? 'Établissement'} description={`Situation du ${formatDate(attendanceService.today())} — ${school?.commune ?? ''}, ${school?.city ?? ''}`} />
      {metrics.error ? <ErrorState error={metrics.error} onRetry={metrics.mutate} /> : !m ? <LoadingBlock rows={4} /> : (
        <>
          <StatGrid>
            <StatCard label="Élèves actifs" value={formatNumber(m.students)} icon={GraduationCap} hint={`${m.girls} filles · ${m.students - m.girls} garçons`} />
            <StatCard label="Présence élèves du jour" value={formatPercent(m.attendanceRate)} icon={UserCheck} tone="success" hint={`${m.absentToday} absents · ${m.lateToday} retards`} />
            <StatCard label="Personnel présent" value={`${m.staffPresent} / ${m.staffExpected}`} icon={Users} tone="info" hint={`${m.staffAbsent} absent(s)`} />
            <StatCard label="Appels réalisés" value={`${m.classesWithRoll} / ${m.classesTotal}`} icon={ClipboardCheck} tone={m.classesWithRoll < m.classesTotal ? 'warning' : 'success'} hint="classes ayant fait l'appel" />
          </StatGrid>
          {can('finance.view') && m.financeByCurrency && (
            <>
              <StatGrid>
                <StatCard label="Frais encaissés USD" value={formatMoney(m.financeByCurrency.USD.collected, 'USD')} icon={CircleDollarSign} tone="success" hint={`sur ${formatMoney(m.financeByCurrency.USD.expected, 'USD')} attendus`} />
                <StatCard label="Frais encaissés CDF" value={formatMoney(m.financeByCurrency.CDF.collected, 'CDF')} icon={CircleDollarSign} tone="success" hint={`sur ${formatMoney(m.financeByCurrency.CDF.expected, 'CDF')} attendus`} />
              </StatGrid>
              <div className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2">
                <CurrencyBalance label="Reste à recouvrer USD" amount={m.financeByCurrency.USD.outstanding} currency="USD" />
                <CurrencyBalance label="Reste à recouvrer CDF" amount={m.financeByCurrency.CDF.outstanding} currency="CDF" />
              </div>
            </>
          )}
          {(can('expenses.view') && m.expensesPendingByCurrency || can('cash.view') && m.cashBalanceByCurrency) && (
            <StatGrid>
              {can('expenses.view') && m.expensesPendingByCurrency && <StatCard label="Dépenses en attente" value={m.expensesPendingByCurrency.count} icon={Receipt} tone="info" hint={`${formatMoney(m.expensesPendingByCurrency.USD, 'USD')} · ${formatMoney(m.expensesPendingByCurrency.CDF, 'CDF')}`} />}
              {can('cash.view') && m.cashBalanceByCurrency && <StatCard label="Soldes des caisses" value={<span className="flex flex-col gap-1 text-base"><span>{formatMoney(m.cashBalanceByCurrency.USD, 'USD')}</span><span>{formatMoney(m.cashBalanceByCurrency.CDF, 'CDF')}</span></span>} icon={Landmark} />}
            </StatGrid>
          )}
        </>
      )}
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Section title="Taux de présence" description="Présence physique quotidienne — élèves et personnel (%)">
          {!trend.data ? <LoadingBlock rows={3} /> : (
            <ChartContainer config={trendConfig} className="h-64 w-full">
              <AreaChart data={trend.data.map((d) => ({ ...d, label: formatShortDate(d.date) }))}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} />
                <YAxis domain={[60, 100]} tickLine={false} axisLine={false} width={36} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Area dataKey="eleves" type="monotone" stroke="var(--color-eleves)" fill="var(--color-eleves)" fillOpacity={0.15} strokeWidth={2} connectNulls />
                <Area dataKey="personnel" type="monotone" stroke="var(--color-personnel)" fill="var(--color-personnel)" fillOpacity={0.1} strokeWidth={2} connectNulls />
              </AreaChart>
            </ChartContainer>
          )}
        </Section>
        <Section title="À traiter" description="Points nécessitant une action">
          {!m ? <LoadingBlock rows={3} /> : (
            <ul className="flex flex-col divide-y text-sm">
              <TodoRow href="/school/attendance" label="Justificatifs en attente" value={m.pendingJustifications} />
              <TodoRow href="/school/teachers" label="Cours non renseignés aujourd'hui" value={m.sessionsMissing} />
              <TodoRow href="/school/teachers" label="Enseignants absents au cours" value={m.sessionsTeacherAbsent} />
              {can('expenses.view') && <TodoRow href="/school/expenses" label="Dépenses à approuver" value={m.expensesPendingCount} />}
              <TodoRow href="/school/attendance" label="Élèves en absences répétées" value={alerts.data?.length ?? 0} />
            </ul>
          )}
        </Section>
      </div>
      {m && can('finance.view') && finance && (
        <Section title="Recouvrement de l'année" description="Les montants USD et CDF restent séparés." actions={<Button variant="outline" size="sm" nativeButton={false} render={<Link href="/school/finance" />}>Voir les finances</Button>}>
          <div className="grid gap-4 sm:grid-cols-2">
            {(['USD', 'CDF'] as const).map((currency) => {
              const amounts = finance[currency]
              const rate = amounts.expected > 0 ? (amounts.collected / amounts.expected) * 100 : 0
              return <div key={currency} className="space-y-2"><div className="flex justify-between gap-2 text-sm"><span>{currency}</span><span>{formatMoney(amounts.collected, currency)} / {formatMoney(amounts.expected, currency)}</span></div><Progress value={rate} aria-label={`Taux de recouvrement ${currency}`} className="h-3" /></div>
            })}
          </div>
        </Section>
      )}
    </RequirePermission>
  )
}

function CurrencyBalance({ label, amount, currency }: { label: string; amount: number; currency: 'USD' | 'CDF' }) {
  return <div className="flex items-center justify-between gap-3 text-sm"><span className="text-muted-foreground">{label}</span><span className="font-mono font-semibold">{formatMoney(amount, currency)}</span></div>
}

function TodoRow({ href, label, value }: { href: string; label: string; value: number }) {
  return (
    <li>
      <Link href={href} className="flex items-center justify-between gap-3 py-2.5 hover:text-primary">
        <span>{label}</span>
        <span className={value > 0 ? 'rounded-md bg-warning/15 px-2 py-0.5 font-mono text-xs font-semibold text-warning-foreground' : 'font-mono text-xs text-muted-foreground'}>{value}</span>
      </Link>
    </li>
  )
}
