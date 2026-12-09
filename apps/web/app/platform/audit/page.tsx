'use client'

import useSWR from 'swr'
import { PageHeader } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { DataTable, type Column } from '@/components/tables/data-table'
import { tenancyService } from '@/features/tenancy/service'
import { formatDateTime } from '@/lib/utils/format'
import type { AuditLog } from '@/types/domain'

const columns: Column<AuditLog>[] = [
  { id: 'at', header: 'Date', value: (r) => r.at, sortable: true, cell: (r) => <span className="font-mono text-xs whitespace-nowrap">{formatDateTime(r.at)}</span> },
  { id: 'actor', header: 'Acteur', value: (r) => r.actor, sortable: true, cell: (r) => r.actor },
  { id: 'action', header: 'Action', value: (r) => r.action, sortable: true, cell: (r) => <span className="font-medium">{r.action}</span> },
  { id: 'target', header: 'Objet', value: (r) => r.target, cell: (r) => r.target },
  { id: 'ctx', header: 'Contexte', value: (r) => r.context, hideOnMobile: true, cell: (r) => r.context },
]

export default function AuditPage() {
  const { data, isLoading, error, mutate } = useSWR(['audit'], () => tenancyService.auditLogs())
  return (
    <RequirePermission permission="platform.audit.view">
      <PageHeader title="Journal d'audit" description="Traçabilité des actions sensibles : finances, présences, notes, accès et paramétrage." />
      <DataTable data={data} isLoading={isLoading} error={error} onRetry={mutate} columns={columns} getRowId={(r) => r.id} exportName="journal-audit" pageSize={20} searchPlaceholder="Rechercher un acteur, une action…" />
    </RequirePermission>
  )
}
