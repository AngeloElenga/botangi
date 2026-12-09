'use client'

import { PageHeader } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { SchoolsTable } from '@/components/tenancy/schools-table'
import { useAuth } from '@/lib/auth/auth-context'

export default function OrgSchoolsPage() {
  const { activeOrganization, can } = useAuth()
  return (
    <RequirePermission permission="org.schools.view">
      <PageHeader title="Mes établissements" description="Chaque établissement est géré séparément : élèves, personnel, caisse et abonnement propres." />
      {activeOrganization && <SchoolsTable organizationId={activeOrganization.id} canManage={can('org.schools.manage')} canSuspend={false} />}
    </RequirePermission>
  )
}
