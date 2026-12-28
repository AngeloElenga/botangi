'use client'

import useSWR from 'swr'
import { Printer } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts'
import { PageHeader, Section } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { StatCard, StatGrid } from '@/components/common/stat-card'
import { LoadingBlock } from '@/components/common/states'
import { Button } from '@/components/ui/button'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { attendanceService } from '@/features/attendance/service'
import { financeService } from '@/features/finance/service'
import { useSchool } from '@/lib/hooks/use-school'
import { formatMoney, formatPercent, formatShortDate } from '@/lib/utils/format'

const attendanceConfig = {
  eleves: { label: 'Élèves', color: 'var(--chart-1)' },
  personnel: { label: 'Personnel', color: 'var(--chart-2)' },
} satisfies ChartConfig
const financeConfig = {
  collectedUsd: { label: 'Encaissé USD', color: 'var(--chart-1)' },
  remainingUsd: { label: 'Reste USD', color: 'var(--chart-4)' },
  collectedCdf: { label: 'Encaissé CDF', color: 'var(--chart-2)' },
  remainingCdf: { label: 'Reste CDF', color: 'var(--chart-3)' },
} satisfies ChartConfig

export default function ReportsPage() {
  const { schoolId, school } = useSchool()
  const trend = useSWR(schoolId ? ['attendance-trend', schoolId] : null, () => attendanceService.trend(schoolId))
  const balances = useSWR(schoolId ? ['balances', schoolId] : null, () => financeService.balances(schoolId))
  const expenses = useSWR(schoolId ? ['expenses', schoolId] : null, () => financeService.expenses(schoolId))
  const fees = useSWR(schoolId ? ['fees', schoolId] : null, () => financeService.fees(schoolId))

  const b = balances.data ?? []
  const dueUsd = b.reduce((sum, row) => sum + (row.amounts.USD?.due ?? 0), 0)
  const dueCdf = b.reduce((sum, row) => sum + (row.amounts.CDF?.due ?? 0), 0)
  const paidUsd = b.reduce((sum, row) => sum + (row.amounts.USD?.paid ?? 0), 0)
  const paidCdf = b.reduce((sum, row) => sum + (row.amounts.CDF?.paid ?? 0), 0)
  const spentUsd = (expenses.data ?? []).filter((expense) => expense.currency === 'USD').reduce((sum, expense) => sum + expense.paidAmount, 0)
  const spentCdf = (expenses.data ?? []).filter((expense) => expense.currency === 'CDF').reduce((sum, expense) => sum + expense.paidAmount, 0)
  const days = (trend.data ?? []).filter((d) => d.eleves !== null)
  const avgAttendance = days.length ? days.reduce((s, d) => s + (d.eleves ?? 0), 0) / days.length : NaN

  const byClass = Object.values(
    b.reduce<Record<string, { className: string; collectedUsd: number; remainingUsd: number; collectedCdf: number; remainingCdf: number }>>((acc, r) => {
      acc[r.className] ??= { className: r.className, collectedUsd: 0, remainingUsd: 0, collectedCdf: 0, remainingCdf: 0 }
      acc[r.className].collectedUsd += r.amounts.USD?.paid ?? 0
      acc[r.className].remainingUsd += r.amounts.USD?.balance ?? 0
      acc[r.className].collectedCdf += r.amounts.CDF?.paid ?? 0
      acc[r.className].remainingCdf += r.amounts.CDF?.balance ?? 0
      return acc
    }, {}),
  ).sort((x, y) => x.className.localeCompare(y.className))

  return (
    <RequirePermission permission="reports.view">
      <PageHeader title="Rapports" description={`Synthèse de ${school?.name ?? "l'établissement"} pour l'année en cours.`} actions={<Button variant="outline" onClick={() => window.print()}><Printer />Imprimer</Button>} />
      <StatGrid>
        <StatCard label="Taux de présence moyen" value={formatPercent(avgAttendance)} tone="success" />
        <StatCard label="Taux de recouvrement" value={<span className="flex flex-col text-sm">USD · {formatPercent(dueUsd ? (paidUsd / dueUsd) * 100 : NaN, 0)}<span className="text-muted-foreground">CDF · {formatPercent(dueCdf ? (paidCdf / dueCdf) * 100 : NaN, 0)}</span></span>} hint={`${formatMoney(paidUsd, 'USD')} / ${formatMoney(dueUsd, 'USD')} · ${formatMoney(paidCdf, 'CDF')} / ${formatMoney(dueCdf, 'CDF')}`} />
        <StatCard label="Dépenses payées" value={<span className="flex flex-col text-sm">{formatMoney(spentUsd, 'USD')}<span className="text-muted-foreground">{formatMoney(spentCdf, 'CDF')}</span></span>} tone="warning" />
        <StatCard label="Résultat de trésorerie" value={<span className="flex flex-col text-sm">{formatMoney(paidUsd - spentUsd, 'USD')}<span className="text-muted-foreground">{formatMoney(paidCdf - spentCdf, 'CDF')}</span></span>} tone={paidUsd - spentUsd >= 0 && paidCdf - spentCdf >= 0 ? 'success' : 'danger'} />
      </StatGrid>
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Présence journalière" description="Pourcentage de présents (retards inclus).">
          {!trend.data ? <LoadingBlock rows={3} /> : (
            <ChartContainer config={attendanceConfig} className="h-64 w-full">
              <LineChart data={trend.data.map((d) => ({ ...d, label: formatShortDate(d.date) }))}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} />
                <YAxis domain={[60, 100]} tickLine={false} axisLine={false} width={32} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Line dataKey="eleves" stroke="var(--color-eleves)" strokeWidth={2} dot={false} connectNulls />
                <Line dataKey="personnel" stroke="var(--color-personnel)" strokeWidth={2} dot={false} connectNulls />
              </LineChart>
            </ChartContainer>
          )}
        </Section>
        <Section title="Recouvrement par classe" description="Les montants USD et CDF sont affichés dans deux graphiques distincts.">
          {!balances.data ? <LoadingBlock rows={3} /> : (
            <div className="grid gap-4 xl:grid-cols-2">
              <div><p className="mb-2 text-sm font-medium">USD</p><ChartContainer config={financeConfig} className="h-64 w-full"><BarChart data={byClass}><CartesianGrid vertical={false} /><XAxis dataKey="className" tickLine={false} axisLine={false} /><YAxis tickLine={false} axisLine={false} width={48} /><ChartTooltip content={<ChartTooltipContent />} /><Bar dataKey="collectedUsd" stackId="usd" fill="var(--color-collectedUsd)" /><Bar dataKey="remainingUsd" stackId="usd" fill="var(--color-remainingUsd)" radius={[4, 4, 0, 0]} /></BarChart></ChartContainer></div>
              <div><p className="mb-2 text-sm font-medium">CDF</p><ChartContainer config={financeConfig} className="h-64 w-full"><BarChart data={byClass}><CartesianGrid vertical={false} /><XAxis dataKey="className" tickLine={false} axisLine={false} /><YAxis tickLine={false} axisLine={false} width={48} /><ChartTooltip content={<ChartTooltipContent />} /><Bar dataKey="collectedCdf" stackId="cdf" fill="var(--color-collectedCdf)" /><Bar dataKey="remainingCdf" stackId="cdf" fill="var(--color-remainingCdf)" radius={[4, 4, 0, 0]} /></BarChart></ChartContainer></div>
            </div>
          )}
        </Section>
      </div>
      <Section title="Recettes par frais">
        <ul className="flex flex-col divide-y text-sm">
          {(fees.data ?? []).map((f) => (
            <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>{f.label} <span className="text-xs text-muted-foreground">({f.categoryLabel})</span></span>
              <span className="font-mono">{formatMoney(f.collected, f.currency)} / {formatMoney(f.expected, f.currency)}</span>
            </li>
          ))}
        </ul>
      </Section>
    </RequirePermission>
  )
}
