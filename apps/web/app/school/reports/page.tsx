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
  collected: { label: 'Encaissé', color: 'var(--chart-1)' },
  remaining: { label: 'Reste', color: 'var(--chart-4)' },
} satisfies ChartConfig

export default function ReportsPage() {
  const { schoolId, school } = useSchool()
  const trend = useSWR(schoolId ? ['attendance-trend', schoolId] : null, () => attendanceService.trend(schoolId))
  const balances = useSWR(schoolId ? ['balances', schoolId] : null, () => financeService.balances(schoolId))
  const expenses = useSWR(schoolId ? ['expenses', schoolId] : null, () => financeService.expenses(schoolId))
  const fees = useSWR(schoolId ? ['fees', schoolId] : null, () => financeService.fees(schoolId))

  const b = balances.data ?? []
  const due = b.reduce((s, r) => s + r.due, 0)
  const paid = b.reduce((s, r) => s + r.paid, 0)
  const spent = (expenses.data ?? []).reduce((s, e) => s + e.paidAmount, 0)
  const days = (trend.data ?? []).filter((d) => d.eleves !== null)
  const avgAttendance = days.length ? days.reduce((s, d) => s + (d.eleves ?? 0), 0) / days.length : NaN

  const byClass = Object.values(
    b.reduce<Record<string, { className: string; collected: number; remaining: number }>>((acc, r) => {
      acc[r.className] ??= { className: r.className, collected: 0, remaining: 0 }
      acc[r.className].collected += r.paid
      acc[r.className].remaining += r.balance
      return acc
    }, {}),
  ).sort((x, y) => x.className.localeCompare(y.className))

  return (
    <RequirePermission permission="reports.view">
      <PageHeader title="Rapports" description={`Synthèse de ${school?.name ?? "l'établissement"} pour l'année en cours.`} actions={<Button variant="outline" onClick={() => window.print()}><Printer />Imprimer</Button>} />
      <StatGrid>
        <StatCard label="Taux de présence moyen" value={formatPercent(avgAttendance)} tone="success" />
        <StatCard label="Taux de recouvrement" value={formatPercent(due ? (paid / due) * 100 : NaN, 0)} hint={`${formatMoney(paid)} / ${formatMoney(due)}`} />
        <StatCard label="Dépenses payées" value={formatMoney(spent)} tone="warning" />
        <StatCard label="Résultat de trésorerie" value={formatMoney(paid - spent)} tone={paid - spent >= 0 ? 'success' : 'danger'} />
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
        <Section title="Recouvrement par classe" description="Montants encaissés et restant dus.">
          {!balances.data ? <LoadingBlock rows={3} /> : (
            <ChartContainer config={financeConfig} className="h-64 w-full">
              <BarChart data={byClass}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="className" tickLine={false} axisLine={false} />
                <YAxis tickLine={false} axisLine={false} width={48} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar dataKey="collected" stackId="a" fill="var(--color-collected)" />
                <Bar dataKey="remaining" stackId="a" fill="var(--color-remaining)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ChartContainer>
          )}
        </Section>
      </div>
      <Section title="Recettes par frais">
        <ul className="flex flex-col divide-y text-sm">
          {(fees.data ?? []).map((f) => (
            <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>{f.label} <span className="text-xs text-muted-foreground">({f.categoryLabel})</span></span>
              <span className="font-mono">{formatMoney(f.collected)} / {formatMoney(f.expected)}</span>
            </li>
          ))}
        </ul>
      </Section>
    </RequirePermission>
  )
}
