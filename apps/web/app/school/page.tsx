'use client'

import Link from 'next/link'
import useSWR from 'swr'
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { AlertTriangle, CircleDollarSign, ClipboardCheck, GraduationCap, Landmark, Receipt, UserCheck, Users } from 'lucide-react'
import { PageHeader, Section } from '@/components/layout/page-header'
import { StatCard, StatGrid } from '@/components/common/stat-card'
import { RequirePermission } from '@/components/layout/app-shell'
import { LoadingBlock, ErrorState } from '@/components/common/states'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { run } from '@/lib/api/run'
import { apiClient } from '@/lib/api/client'
import { schoolMetrics, type SchoolMetrics } from '@/lib/demo/metrics'
import { attendanceService } from '@/features/attendance/service'
import { useSchool } from '@/lib/hooks/use-school'
import { formatDate, formatShortDate, formatMoney, formatNumber, formatPercent } from '@/lib/utils/format'

const trendConfig = {
  eleves: { label: 'Élèves', color: 'var(--chart-1)' },
  personnel: { label: 'Personnel', color: 'var(--chart-2)' },
} satisfies ChartConfig

export default function SchoolDashboard() {
  const { schoolId, school, can } = useSchool()
  const metrics = useSWR(schoolId ? ['metrics', schoolId] : null, () => run(() => apiClient.get<SchoolMetrics>(`/schools/${schoolId}/dashboard`), () => schoolMetrics(schoolId)))
  const trend = useSWR(schoolId ? ['attendance-trend', schoolId] : null, () => attendanceService.trend(schoolId))
  const alerts = useSWR(schoolId ? ['attendance-alerts', schoolId] : null, () => attendanceService.alerts(schoolId))
  const m = metrics.data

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
          {can('finance.view') && (
            <StatGrid>
              <StatCard label="Frais encaissés" value={formatMoney(m.collected)} icon={CircleDollarSign} tone="success" hint={`${formatPercent(m.collectionRate, 0)} des ${formatMoney(m.expected)} attendus`} />
              <StatCard label="Reste à recouvrer" value={formatMoney(m.outstanding)} icon={AlertTriangle} tone="warning" />
              <StatCard label="Dépenses en attente" value={m.expensesPendingCount} icon={Receipt} tone="info" hint={formatMoney(m.expensesPendingAmount)} />
              <StatCard label="Solde des caisses" value={formatMoney(m.cashBalance)} icon={Landmark} />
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
      {m && can('finance.view') && (
        <Section title="Recouvrement de l'année" description={`${formatMoney(m.collected)} encaissés sur ${formatMoney(m.expected)}`} actions={<Button variant="outline" size="sm" nativeButton={false} render={<Link href="/school/finance" />}>Voir les finances</Button>}>
          <Progress value={m.collectionRate} aria-label="Taux de recouvrement" className="h-3" />
        </Section>
      )}
    </RequirePermission>
  )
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
