'use client'

import useSWR from 'swr'
import { PageHeader, Section } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { LoadingBlock } from '@/components/common/states'
import { StatusBadge } from '@/components/common/status-badge'
import { DataTable, type Column } from '@/components/tables/data-table'
import { tenancyService } from '@/features/tenancy/service'
import type { Role, User } from '@/types/domain'

type UserRow = User & { contextLabel: string; roleLabel: string }

const userCols: Column<UserRow>[] = [
  { id: 'name', header: 'Utilisateur', value: (r) => r.name, sortable: true, cell: (r) => <div className="flex flex-col"><span className="font-medium">{r.name}</span><span className="font-mono text-xs text-muted-foreground">{r.email}</span></div> },
  { id: 'role', header: 'Rôle', value: (r) => r.roleLabel, sortable: true, cell: (r) => r.roleLabel },
  { id: 'status', header: 'Statut', value: (r) => r.status, cell: (r) => <StatusBadge tone={r.status === 'actif' ? 'success' : 'neutral'}>{r.status === 'actif' ? 'Actif' : 'Désactivé'}</StatusBadge> },
]

export default function RolesPage() {
  const roles = useSWR(['platform-roles'], () => tenancyService.roles())
  const users = useSWR(['platform-users'], () => tenancyService.users())

  return (
    <RequirePermission permission="platform.users.manage">
      <PageHeader
        title="Rôles et permissions BOTANGI"
        description="Les comptes de la plateforme restent séparés des équipes des établissements. Chaque organisation gère les rôles de ses propres agents."
      />
      {!roles.data ? (
        <LoadingBlock />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {roles.data.map((role: Role) => (
            <article key={role.id} className="flex flex-col gap-3 rounded-xl border bg-card p-4">
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-semibold">{role.label}</h2>
                <StatusBadge tone="primary">Plateforme</StatusBadge>
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">{role.description}</p>
              <div className="flex flex-wrap gap-1">
                {role.permissions.map((permission) => <code key={permission} className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">{permission}</code>)}
              </div>
            </article>
          ))}
        </div>
      )}
      <Section title="Comptes administrateurs BOTANGI">
        <DataTable data={users.data} isLoading={users.isLoading} error={users.error} onRetry={users.mutate} columns={userCols} getRowId={(row) => row.id} exportName="administrateurs-botangi" />
      </Section>
    </RequirePermission>
  )
}
