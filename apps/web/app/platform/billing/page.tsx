'use client'

import { PageHeader } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { BillingView } from '@/components/tenancy/billing-view'

export default function PlatformBillingPage() {
  return (
    <RequirePermission permission="platform.subscriptions.manage">
      <PageHeader title="Facturation BOTANGI" description="Factures d'abonnement et paiements des organisations clientes. Ces montants sont distincts des frais scolaires des élèves." />
      <BillingView canRecord />
    </RequirePermission>
  )
}
