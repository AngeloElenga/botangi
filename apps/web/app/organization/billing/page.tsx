'use client'

import { PageHeader } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { BillingView } from '@/components/tenancy/billing-view'
import { useAuth } from '@/lib/auth/auth-context'

export default function OrgBillingPage() {
  const { activeOrganization } = useAuth()
  return (
    <RequirePermission permission="org.billing.view">
      <PageHeader title="Abonnement BOTANGI" description="Factures de vos établissements et paiements consolidés. Contactez BOTANGI pour enregistrer un règlement." />
      {activeOrganization && <BillingView organizationId={activeOrganization.id} canRecord={false} />}
    </RequirePermission>
  )
}
