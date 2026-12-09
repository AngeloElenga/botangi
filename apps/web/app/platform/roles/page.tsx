'use client'

import useSWR from 'swr'
import { PageHeader, Section } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { LoadingBlock } from '@/components/common/states'
import { StatusBadge } from '@/components/common/status-badge'
import { DataTable, type Column } from '@/components/tables/data-table'
import { tenancyService } from '@/features/tenancy/service'
import type { User } from '@/types/domain'

const SCOPE: Record<string, string> = { platform: 'Plateforme', organization: 'Organisation', school: 'Établissement', guardian: 'Parent' }

type UserRow = User & { contextLabel: string; roleLabel: string }

const userCols: Column<UserRow>[] = [
  { id: 'name', header: 'Utilisateur', value: (r) => r.name, sortable: true, cell: (r) => <div className="flex flex-col"><span className="font-medium">{r.name}</span><span className="font-mono text-xs text-muted-foreground">{r.email}</span></div> },
  { id: 'role', header: 'Rôle', value: (r) => r.roleLabel, sortable: true, cell: (r) => r.roleLabel },
  { id: 'ctx', header: 'Contexte', value: (r) => r.contextLabel, hideOnMobile: true, cell: (r) => r.contextLabel },
  { id: 'status', header: 'Statut', value: (r) => r.status, cell: (r) => <StatusBadge tone={r.status === 'actif' ? 'success' : 'neutral'}>{r.status === 'actif' ? 'Actif' : 'Désactivé'}</StatusBadge> },
]

export default function RolesPage() {
  const roles = useSWR(['roles'], () => tenancyService.roles())
  const users = useSWR(['users', 'all'], () => tenancyService.users())
  return (
    <RequirePermission permission="platform.users.manage">
      <PageHeader title="Rôles et permissions" description="Les permissions s'appliquent dans un contexte : plateforme, organisation, établissement ou parent. Le backend reste l'autorité finale." />
      {!roles.data ? (
        <LoadingBlock />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {roles.data.map((r) => (
            <article key={r.id} className="flex flex-col gap-3 rounded-xl border bg-card p-4">
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-semibold">{r.label}</h2>
                <StatusBadge tone="primary">{SCOPE[r.scope]}</StatusBadge>
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">{r.description}</p>
              <div className="flex flex-wrap gap-1">
                {r.permissions.map((p) => <code key={p} className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">{p}</code>)}
              </div>
            </article>
          ))}
        </div>
      )}
      <Section title="Comptes utilisateurs">
        <DataTable data={users.data} isLoading={users.isLoading} columns={userCols} getRowId={(r) => r.id} exportName="utilisateurs" />
      </Section>
    </RequirePermission>
  )
}
