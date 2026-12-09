'use client'

import { PageHeader } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { SchoolsTable } from '@/components/tenancy/schools-table'

export default function PlatformSchoolsPage() {
  return (
    <RequirePermission permission="platform.organizations.manage">
      <PageHeader title="Établissements" description="Tous les établissements de toutes les organisations clientes. La suspension bloque l'accès sans supprimer les données." />
      <SchoolsTable canManage canSuspend />
    </RequirePermission>
  )
}
