'use client'

import useSWR from 'swr'
import Link from 'next/link'
import { Building2, CircleDollarSign, GraduationCap, School } from 'lucide-react'
import { PageHeader, Section } from '@/components/layout/page-header'
import { StatCard, StatGrid } from '@/components/common/stat-card'
import { RequirePermission } from '@/components/layout/app-shell'
import { DataTable, type Column } from '@/components/tables/data-table'
import { Status } from '@/components/common/status-badge'
import { LoadingBlock, ErrorState } from '@/components/common/states'
import { tenancyService, type SchoolWithMetrics } from '@/features/tenancy/service'
import { formatMoney, formatNumber, formatPercent, formatDateTime } from '@/lib/utils/format'
import { Button } from '@/components/ui/button'

const columns: Column<SchoolWithMetrics>[] = [
  { id: 'name', header: 'Établissement', value: (r) => r.name, sortable: true, cell: (r) => <div className="flex flex-col"><span className="font-medium">{r.name}</span><span className="text-xs text-muted-foreground">{r.organizationName}</span></div> },
  { id: 'city', header: 'Ville', value: (r) => r.city, sortable: true, hideOnMobile: true, cell: (r) => r.city },
  { id: 'students', header: 'Élèves', align: 'right', value: (r) => r.metrics.students, sortable: true, cell: (r) => <span className="font-mono tabular-nums">{formatNumber(r.metrics.students)}</span> },
  { id: 'att', header: 'Présence', align: 'right', value: (r) => r.metrics.attendanceRate, sortable: true, hideOnMobile: true, cell: (r) => <span className="font-mono tabular-nums">{formatPercent(r.metrics.attendanceRate)}</span> },
  { id: 'plan', header: 'Plan', value: (r) => r.subscription?.planName, hideOnMobile: true, cell: (r) => r.subscription?.planName ?? '—' },
  { id: 'status', header: 'Statut', value: (r) => r.status, cell: (r) => <Status value={r.status} /> },
]

export default function PlatformDashboard() {
  const orgs = useSWR(['organizations'], () => tenancyService.organizations())
  const schools = useSWR(['schools'], () => tenancyService.schoolsWithMetrics())
  const audit = useSWR(['audit'], () => tenancyService.auditLogs())

  return (
    <RequirePermission permission="platform.dashboard">
      <PageHeader title="Tableau de bord plateforme" description="Vue d'ensemble des organisations clientes, établissements et abonnements BOTANGI." />
      {orgs.error || schools.error ? (
        <ErrorState error={orgs.error ?? schools.error} onRetry={() => { orgs.mutate(); schools.mutate() }} />
      ) : !orgs.data || !schools.data ? (
        <LoadingBlock rows={3} />
      ) : (
        <StatGrid>
          <StatCard label="Organisations clientes" value={orgs.data.length} icon={Building2} hint={`${orgs.data.filter((o) => o.status === 'active').length} actives`} />
          <StatCard label="Établissements" value={schools.data.length} icon={School} tone="info" hint={`${schools.data.filter((s) => s.status === 'suspendue').length} suspendus`} />
          <StatCard label="Élèves actifs" value={formatNumber(schools.data.reduce((s, x) => s + x.metrics.students, 0))} icon={GraduationCap} tone="success" />
          <StatCard label="Factures BOTANGI impayées" value={orgs.data.some((organization) => organization.outstandingInvoices !== undefined) ? formatMoney(orgs.data.reduce((sum, organization) => sum + (organization.outstandingInvoices ?? 0), 0)) : '—'} icon={CircleDollarSign} tone="warning" />
        </StatGrid>
      )}
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Section title="Établissements" actions={<Button variant="outline" size="sm" nativeButton={false} render={<Link href="/platform/schools" />}>Tout voir</Button>}>
          <DataTable data={schools.data} isLoading={schools.isLoading} columns={columns} getRowId={(r) => r.id} pageSize={8} />
        </Section>
        <Section title="Activité récente" description="Dernières actions tracées">
          {!audit.data ? (
            <LoadingBlock rows={4} />
          ) : (
            <ol className="flex flex-col divide-y">
              {audit.data.slice(0, 8).map((a) => (
                <li key={a.id} className="flex flex-col gap-0.5 py-2.5 first:pt-0">
                  <p className="text-sm"><span className="font-medium">{a.action}</span> — {a.target}</p>
                  <p className="text-xs text-muted-foreground">{a.actor} · {a.context} · {formatDateTime(a.at)}</p>
                </li>
              ))}
            </ol>
          )}
        </Section>
      </div>
    </RequirePermission>
  )
}
