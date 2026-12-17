'use client'

import { PageHeader } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { OrganizationSubscriptionView } from '@/components/tenancy/organization-subscription-view'
import { useAuth } from '@/lib/auth/auth-context'

export default function OrgBillingPage() {
  const { activeOrganization } = useAuth()
  return (
    <RequirePermission permission="org.billing.view">
      <PageHeader title="Abonnement BOTANGI" description="Consultez l’essai de chaque établissement, choisissez une offre et réglez en USD ou CDF par CinetPay." />
      {activeOrganization && <OrganizationSubscriptionView organizationId={activeOrganization.id} />}
    </RequirePermission>
  )
}
