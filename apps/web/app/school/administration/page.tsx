'use client'

import useSWR from 'swr'
import { PageHeader } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { StatusBadge } from '@/components/common/status-badge'
import { DataTable, type Column } from '@/components/tables/data-table'
import { tenancyService } from '@/features/tenancy/service'
import { useSchool } from '@/lib/hooks/use-school'

export default function AdministrationPage() {
  const { schoolId, school } = useSchool()
  const { data, error, isLoading, mutate } = useSWR(school ? ['users', school.organizationId] : null, () => tenancyService.users(school!.organizationId))
  const rows = (data ?? []).filter((u) => u.memberships.some((m) => m.scopeId === schoolId))
  type Row = (typeof rows)[number]
  const columns: Column<Row>[] = [
    { id: 'name', header: 'Utilisateur', value: (r) => r.name, sortable: true, cell: (r) => <div className="flex flex-col"><span className="font-medium">{r.name}</span><span className="text-xs text-muted-foreground">{r.email}</span></div> },
    { id: 'role', header: 'Rôle', value: (r) => r.roleLabel, sortable: true, cell: (r) => <StatusBadge tone="primary">{r.roleLabel}</StatusBadge> },
  ]
  return (
    <RequirePermission permission="settings.manage">
      <PageHeader title="Administration" description="Comptes ayant accès à cet établissement. Les invitations se gèrent depuis l'espace organisation." />
      <DataTable data={data ? rows : undefined} isLoading={isLoading} error={error} onRetry={mutate} columns={columns} getRowId={(r) => r.id} exportName="utilisateurs-etablissement" />
    </RequirePermission>
  )
}
