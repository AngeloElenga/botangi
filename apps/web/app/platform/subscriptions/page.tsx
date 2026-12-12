'use client'

import useSWR from 'swr'
import { Check } from 'lucide-react'
import { PageHeader, Section } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { DataTable, type Column } from '@/components/tables/data-table'
import { Status } from '@/components/common/status-badge'
import { LoadingBlock } from '@/components/common/states'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { tenancyService } from '@/features/tenancy/service'
import { useAction } from '@/lib/hooks/use-school'
import { formatDate, formatMoney } from '@/lib/utils/format'
import type { Subscription } from '@/types/domain'

type Row = Subscription & { schoolName: string; organizationName: string }

export default function SubscriptionsPage() {
  const plans = useSWR(['plans'], () => tenancyService.plans())
  const subs = useSWR(['subscriptions'], () => tenancyService.subscriptions())
  const { exec, pending } = useAction()

  const columns: Column<Row>[] = [
    { id: 'school', header: 'Établissement', value: (r) => r.schoolName, sortable: true, cell: (r) => <div className="flex flex-col"><span className="font-medium">{r.schoolName}</span><span className="text-xs text-muted-foreground">{r.organizationName}</span></div> },
    {
      id: 'plan', header: 'Plan', value: (r) => plans.data?.find((p) => p.id === r.planId)?.name,
      cell: (r) => (
        <Select value={r.planId} onValueChange={(v) => exec(() => tenancyService.changePlan(r.id, v), { success: 'Plan modifié.', revalidate: ['subscriptions'] })}>
          <SelectTrigger size="sm" className="w-40" aria-label={`Plan de ${r.schoolName}`} disabled={pending}><SelectValue /></SelectTrigger>
          <SelectContent>{plans.data?.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
        </Select>
      ),
    },
    { id: 'start', header: 'Début', value: (r) => r.startDate, hideOnMobile: true, cell: (r) => formatDate(r.startDate) },
    { id: 'end', header: 'Échéance', value: (r) => r.endDate, sortable: true, cell: (r) => formatDate(r.endDate) },
    { id: 'status', header: 'Statut', value: (r) => r.status, cell: (r) => <Status value={r.status} /> },
  ]

  return (
    <RequirePermission permission="platform.subscriptions.manage">
      <PageHeader title="Plans et abonnements" description="Chaque établissement possède son propre abonnement BOTANGI, facturé à son organisation." />
      {!plans.data ? (
        <LoadingBlock rows={2} />
      ) : (
        <div className="grid gap-4 md:grid-cols-3">
          {plans.data.map((p) => (
            <div key={p.id} className="flex flex-col gap-4 rounded-xl border bg-card p-5">
              <div className="flex flex-col gap-1">
                <h2 className="font-semibold">{p.name}</h2>
                <p className="font-mono text-2xl font-semibold">{formatMoney(p.monthlyPrice)}<span className="text-sm font-normal text-muted-foreground"> / mois</span></p>
                <p className="text-xs text-muted-foreground">{p.studentLimit ? `Jusqu'à ${p.studentLimit} élèves` : 'Élèves illimités'}</p>
              </div>
              <ul className="flex flex-col gap-2 text-sm">
                {p.features.map((f) => <li key={f} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-success" />{f}</li>)}
              </ul>
            </div>
          ))}
        </div>
      )}
      <Section title="Abonnements des établissements">
        <DataTable data={subs.data} isLoading={subs.isLoading} error={subs.error} columns={columns} getRowId={(r) => r.id} exportName="abonnements" />
      </Section>
    </RequirePermission>
  )
}
