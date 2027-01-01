'use client'

import { useParams } from 'next/navigation'
import useSWR from 'swr'
import { CheckCircle2, CircleX, LoaderCircle } from 'lucide-react'
import { PageHeader } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { ErrorState, LoadingBlock } from '@/components/common/states'
import { Button } from '@/components/ui/button'
import { parentService } from '@/features/parent/service'
import { useAction } from '@/lib/hooks/use-school'
import { formatMoney } from '@/lib/utils/format'
import { EstablishmentLogo } from '@/components/common/establishment-logo'
import { openReceiptWindow } from '@/lib/utils/open-receipt'
import { ReceiptPrintMenu } from '@/components/common/receipt-print-menu'

export default function ParentMobilePaymentStatusPage() {
  const params = useParams<{ id: string }>()
  const { data, error, mutate } = useSWR(params.id ? ['parent-mobile-payment', params.id] : null, () => parentService.mobilePayment(params.id), { refreshInterval: 4000 })
  const { exec, pending } = useAction()

  const simulate = (outcome: 'success' | 'failure') => void exec(async () => {
    await parentService.simulateMobilePayment(params.id, outcome)
    await mutate()
  }, { success: outcome === 'success' ? 'Paiement simulé et confirmé par Botangi.' : 'Le paiement simulé a été annulé.' })

  return (
    <RequirePermission permission="parent.portal">
      <PageHeader title="Suivi du paiement" description="Le reçu n’est disponible qu’après la confirmation enregistrée par Laravel." />
      {error ? <ErrorState error={error} onRetry={mutate} /> : !data ? <LoadingBlock rows={3} /> : (
        <section className="mx-auto flex w-full max-w-2xl flex-col gap-4 rounded-xl border bg-card p-5">
          <div className="flex items-center gap-3">{data.status === 'CONFIRMEE' ? <CheckCircle2 className="size-8 text-emerald-600" /> : data.status === 'ECHOUEE' ? <CircleX className="size-8 text-destructive" /> : <LoaderCircle className="size-8 animate-spin text-primary" />}<div><h2 className="font-semibold">{data.status === 'CONFIRMEE' ? 'Paiement confirmé' : data.status === 'ECHOUEE' ? 'Paiement échoué ou annulé' : 'En attente de l’opérateur'}</h2><p className="text-sm text-muted-foreground">Référence {data.reference}</p></div></div>
          <div className="flex items-center gap-3 rounded-lg border bg-card p-4"><EstablishmentLogo name={data.schoolName} logoUrl={data.schoolLogoUrl} /><div><p className="font-semibold">{data.schoolName}</p><p className="text-sm text-muted-foreground">Établissement de paiement</p></div></div>
          <dl className="grid gap-3 rounded-lg bg-muted/40 p-4 text-sm sm:grid-cols-2"><div><dt className="text-muted-foreground">Élève</dt><dd className="font-medium">{data.studentName}</dd></div><div><dt className="text-muted-foreground">Établissement</dt><dd className="font-medium">{data.schoolName}</dd></div><div><dt className="text-muted-foreground">Montant</dt><dd className="font-mono font-semibold">{formatMoney(data.amount, data.currency)}</dd></div><div><dt className="text-muted-foreground">Opérateur</dt><dd className="font-medium">{data.operator.replaceAll('_', ' ')}</dd></div><div><dt className="text-muted-foreground">Mode de règlement</dt><dd className="font-medium">{data.settlementMode === 'COLLECTE_BOTANGI' ? 'Collecte Botangi' : 'Marchand de l’établissement'}</dd></div>{data.receiptNo && <div><dt className="text-muted-foreground">Reçu</dt><dd className="font-mono font-semibold">{data.receiptNo}</dd></div>}{data.failureReason && <div className="sm:col-span-2"><dt className="text-muted-foreground">Détail</dt><dd>{data.failureReason}</dd></div>}</dl>
          {data.status === 'EN_ATTENTE_CONFIRMATION' && data.canSimulate && <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4"><p className="font-medium">Passerelle de test FakeGateway</p><p className="mt-1 text-sm text-muted-foreground">Ces boutons simulent le retour de l’opérateur. Le serveur vérifie le solde, enregistre l’imputation, puis crée le reçu uniquement en cas de succès.</p><div className="mt-3 flex flex-wrap gap-2"><Button disabled={pending} onClick={() => simulate('success')}>Simuler la confirmation opérateur</Button><Button disabled={pending} variant="outline" onClick={() => simulate('failure')}>Simuler l’échec / annulation USSD</Button></div></div>}
          {data.receiptNo && <ReceiptPrintMenu label="Ouvrir le reçu" onSelect={(format) => void exec(() => openReceiptWindow(() => parentService.downloadMobileReceipt(params.id, format)), { success: 'Reçu ouvert.' })} />}
        </section>
      )}
    </RequirePermission>
  )
}
