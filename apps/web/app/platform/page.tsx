'use client'

import useSWR from 'swr'
import Link from 'next/link'
import { Building2, CircleDollarSign, GraduationCap, School, UsersRound } from 'lucide-react'
import { PageHeader, Section } from '@/components/layout/page-header'
import { StatCard, StatGrid } from '@/components/common/stat-card'
import { RequirePermission } from '@/components/layout/app-shell'
import { DataTable, type Column } from '@/components/tables/data-table'
import { Status } from '@/components/common/status-badge'
import { LoadingBlock, ErrorState } from '@/components/common/states'
import { tenancyService, type EstablishmentSummary, type PlatformDashboardSummary as PlatformDashboardData, type SchoolWithMetrics } from '@/features/tenancy/service'
import { IS_DEMO } from '@/lib/config/env'
import { formatMoney, formatNumber, formatPercent, formatDateTime, formatDate } from '@/lib/utils/format'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/auth/auth-context'
import { EstablishmentLogo } from '@/components/common/establishment-logo'

const demoColumns: Column<SchoolWithMetrics>[] = [
  { id: 'name', header: 'Établissement', value: (school) => school.name, sortable: true, cell: (school) => <div className="flex flex-col"><span className="font-medium">{school.name}</span><span className="text-xs text-muted-foreground">{school.organizationName}</span></div> },
  { id: 'city', header: 'Ville', value: (school) => school.city, sortable: true, hideOnMobile: true, cell: (school) => school.city },
  { id: 'students', header: 'Élèves', align: 'right', value: (school) => school.metrics.students, sortable: true, cell: (school) => <span className="font-mono tabular-nums">{formatNumber(school.metrics.students)}</span> },
  { id: 'att', header: 'Présence', align: 'right', value: (school) => school.metrics.attendanceRate, sortable: true, hideOnMobile: true, cell: (school) => <span className="font-mono tabular-nums">{formatPercent(school.metrics.attendanceRate)}</span> },
  { id: 'plan', header: 'Plan', value: (school) => school.subscription?.planName, hideOnMobile: true, cell: (school) => school.subscription?.planName ?? '—' },
  { id: 'status', header: 'Statut', value: (school) => school.status, cell: (school) => <Status value={school.status} /> },
]

const establishmentColumns: Column<EstablishmentSummary>[] = [
  { id: 'name', header: 'Établissement', value: (establishment) => establishment.name, sortable: true, cell: (establishment) => <div className="flex items-center gap-2"><EstablishmentLogo name={establishment.name} logoUrl={establishment.logoUrl} className="size-9 rounded-md" /><span className="font-medium">{establishment.name}</span></div> },
  { id: 'organization', header: 'Organisation', value: (establishment) => establishment.organizationName, sortable: true, cell: (establishment) => establishment.organizationName },
  { id: 'created', header: 'Création', value: (establishment) => establishment.createdAt, cell: (establishment) => formatDate(establishment.createdAt) },
]

export default function PlatformDashboard() {
  const { can } = useAuth()
  const canManageOrganizations = can('platform.organizations.manage')
  const organizations = useSWR(IS_DEMO || canManageOrganizations ? ['organizations'] : null, () => tenancyService.organizations())
  const demoSchools = useSWR(IS_DEMO ? ['schools'] : null, () => tenancyService.schoolsWithMetrics())
  const establishments = useSWR(!IS_DEMO && canManageOrganizations ? ['establishments'] : null, () => tenancyService.establishments())
  const dashboard = useSWR(!IS_DEMO ? ['platform-dashboard'] : null, () => tenancyService.platformDashboard())
  const audit = useSWR(IS_DEMO ? ['audit'] : null, () => tenancyService.auditLogs())

  return (
    <RequirePermission permission="platform.dashboard">
      <PageHeader title="Tableau de bord plateforme" description="Vue d'ensemble des organisations clientes, établissements et abonnements BOTANGI." />
      {IS_DEMO ? (
        <DemoDashboard organizations={organizations} schools={demoSchools} audit={audit} />
      ) : (
        <PlatformDashboardSummary establishments={establishments} dashboard={dashboard} canManageOrganizations={canManageOrganizations} />
      )}
    </RequirePermission>
  )
}

function DemoDashboard({
  organizations,
  schools,
  audit,
}: {
  organizations: ReturnType<typeof useSWR<Awaited<ReturnType<typeof tenancyService.organizations>>>>
  schools: ReturnType<typeof useSWR<Awaited<ReturnType<typeof tenancyService.schoolsWithMetrics>>>>
  audit: ReturnType<typeof useSWR<Awaited<ReturnType<typeof tenancyService.auditLogs>>>>
}) {
  if (organizations.error || schools.error) {
    return <ErrorState error={organizations.error ?? schools.error} onRetry={() => { organizations.mutate(); schools.mutate() }} />
  }

  if (!organizations.data || !schools.data) {
    return <LoadingBlock rows={3} />
  }

  return (
    <>
      <StatGrid>
        <StatCard label="Organisations clientes" value={organizations.data.length} icon={Building2} hint={organizations.data.filter((organization) => organization.status === 'active').length + ' actives'} />
        <StatCard label="Établissements" value={schools.data.length} icon={School} tone="info" hint={schools.data.filter((school) => school.status === 'suspendue').length + ' suspendus'} />
        <StatCard label="Élèves actifs" value={formatNumber(schools.data.reduce((sum, school) => sum + school.metrics.students, 0))} icon={GraduationCap} tone="success" />
        <StatCard label="Factures BOTANGI impayées" value={formatMoney(organizations.data.reduce((sum, organization) => sum + (organization.outstandingInvoices ?? 0), 0))} icon={CircleDollarSign} tone="warning" />
      </StatGrid>
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Section title="Établissements" actions={<Button variant="outline" size="sm" nativeButton={false} render={<Link href="/platform/schools" />}>Tout voir</Button>}>
          <DataTable data={schools.data} isLoading={schools.isLoading} columns={demoColumns} getRowId={(school) => school.id} pageSize={8} />
        </Section>
        <Section title="Activité récente" description="Dernières actions tracées">
          {!audit.data ? (
            <LoadingBlock rows={4} />
          ) : (
            <ol className="flex flex-col divide-y">
              {audit.data.slice(0, 8).map((entry) => (
                <li key={entry.id} className="flex flex-col gap-0.5 py-2.5 first:pt-0">
                  <p className="text-sm"><span className="font-medium">{entry.action}</span> — {entry.target}</p>
                  <p className="text-xs text-muted-foreground">{entry.actor} · {entry.context} · {formatDateTime(entry.at)}</p>
                </li>
              ))}
            </ol>
          )}
        </Section>
      </div>
    </>
  )
}

function PlatformDashboardSummary({
  establishments,
  dashboard,
  canManageOrganizations,
}: {
  establishments: ReturnType<typeof useSWR<Awaited<ReturnType<typeof tenancyService.establishments>>>>
  dashboard: ReturnType<typeof useSWR<PlatformDashboardData>>
  canManageOrganizations: boolean
}) {
  if (dashboard.error) {
    return <ErrorState error={dashboard.error} onRetry={dashboard.mutate} />
  }

  if (!dashboard.data) {
    return <LoadingBlock rows={3} />
  }

  return (
    <div className="flex flex-col gap-6">
      <StatGrid>
        <StatCard label="Organisations clientes" value={formatNumber(dashboard.data.organizationsCount)} icon={Building2} />
        <StatCard label="Établissements" value={formatNumber(dashboard.data.establishmentsCount)} icon={School} tone="info" />
        <StatCard label="Élèves actifs" value={formatNumber(dashboard.data.activeStudentsCount)} icon={GraduationCap} tone="success" hint="Inscrits dans une année scolaire active" />
        <StatCard label="Abonnements à finaliser" value={formatNumber(dashboard.data.subscriptions.pendingPayment + dashboard.data.subscriptions.pendingVerification)} icon={UsersRound} tone="warning" hint={`${formatNumber(dashboard.data.subscriptions.trialing)} en essai · ${formatNumber(dashboard.data.subscriptions.active)} actifs`} />
      </StatGrid>
      {canManageOrganizations && (
        <Section title="Établissements" actions={<Button variant="outline" size="sm" nativeButton={false} render={<Link href="/platform/schools" />}>Gérer les établissements</Button>}>
          {establishments.error ? (
            <ErrorState error={establishments.error} onRetry={establishments.mutate} />
          ) : (
            <DataTable
              data={establishments.data}
              isLoading={establishments.isLoading}
              columns={establishmentColumns}
              getRowId={(establishment) => establishment.id}
              pageSize={8}
            />
          )}
        </Section>
      )}
    </div>
  )
}
