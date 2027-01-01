'use client'

import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import useSWR from 'swr'
import { BadgeCheck, FileQuestion, ShieldCheck } from 'lucide-react'
import { PageHeader, Section } from '@/components/layout/page-header'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/common/states'
import { documentVerificationService } from '@/features/documents/verification'
import { getPublicAppOrigin } from '@/lib/config/env'
import { formatDateTime, formatMoney } from '@/lib/utils/format'

const statusLabels: Record<string, string> = {
  VALIDE: 'Valide',
  ANNULE: 'Annulé',
  APPROUVEE: 'Approuvée',
  REFUSEE: 'Refusée',
  EXPIREE: 'Expirée',
  HONOREE: 'Honorée',
  EN_ATTENTE: 'En attente',
}

function VerificationContent() {
  const searchParams = useSearchParams()
  const token = searchParams.get('token') ?? ''
  const path = searchParams.get('path') ?? ''
  const { data, error, mutate, isLoading } = useSWR(token || path ? ['verified-document', token, path] : null, () => documentVerificationService.verify({ token: token || undefined, path: path || undefined }))

  return (
    <main className="mx-auto w-full max-w-2xl p-4 py-10 sm:p-8">
      <PageHeader title="Vérification d’un document" description="Botangi vérifie la signature et l’état du document auprès de l’établissement émetteur." />
      <Section title="Résultat de vérification">
        {!token && !path ? <EmptyState icon={FileQuestion} title="Scannez le QR code du document" description="Le QR code ouvre un lien vérifié par Botangi. Cette page confirme si le document existe et indique son état actuel." /> : error ? <ErrorState error={error} onRetry={mutate} /> : isLoading || !data ? <LoadingBlock rows={3} /> : (
          <div className="rounded-xl border bg-card p-5">
            <div className="flex items-start gap-3">
              <BadgeCheck className={`mt-0.5 size-6 shrink-0 ${data.authentic ? 'text-emerald-600' : 'text-destructive'}`} />
              <div className="min-w-0"><h2 className="font-semibold">{data.authentic ? 'Document authentique' : 'Document non vérifié'}</h2><p className="mt-1 text-sm text-muted-foreground">Vérifié par Botangi · {data.establishment_name}</p></div>
            </div>
            <dl className="mt-5 grid gap-3 border-t pt-4 text-sm sm:grid-cols-2">
              <div><dt className="text-muted-foreground">Référence</dt><dd className="font-mono font-medium">{data.reference}</dd></div>
              <div><dt className="text-muted-foreground">Type</dt><dd className="font-medium">{data.document_type === 'RECU_SCOLAIRE' ? 'Reçu scolaire' : data.document_type === 'DEROGATION' ? 'Billet de dérogation' : 'Bon de sortie de caisse'}</dd></div>
              <div><dt className="text-muted-foreground">{data.document_type === 'BON_SORTIE_CAISSE' ? 'Bénéficiaire' : 'Élève'}</dt><dd className="font-medium">{data.beneficiary_name ?? data.student_name ?? '—'}</dd></div>
              <div><dt className="text-muted-foreground">État actuel</dt><dd className="font-medium">{statusLabels[data.status] ?? data.status}</dd></div>
              {data.student_matricule && <div><dt className="text-muted-foreground">Matricule</dt><dd className="font-mono">{data.student_matricule}</dd></div>}
              {data.issued_at && <div><dt className="text-muted-foreground">Émis le</dt><dd>{formatDateTime(data.issued_at)}</dd></div>}
              {data.amount !== undefined && data.currency && <div><dt className="text-muted-foreground">{data.document_type === 'BON_SORTIE_CAISSE' ? 'Montant sorti' : 'Montant encaissé'}</dt><dd className="font-mono">{formatMoney(data.amount, data.currency as 'USD' | 'CDF')}</dd></div>}
              {data.amount_applied !== undefined && data.currency_applied && <div><dt className="text-muted-foreground">Imputé à la dépense</dt><dd className="font-mono">{formatMoney(data.amount_applied, data.currency_applied as 'USD' | 'CDF')}</dd></div>}
              {data.cashbox_name && <div><dt className="text-muted-foreground">Caisse</dt><dd className="font-medium">{data.cashbox_name}</dd></div>}
              {data.description && <div className="sm:col-span-2"><dt className="text-muted-foreground">Motif</dt><dd className="font-medium">{data.description}</dd></div>}
              {data.valid_until && <div><dt className="text-muted-foreground">Valable jusqu’au</dt><dd>{data.valid_until}</dd></div>}
            </dl>
            <p className="mt-4 flex items-start gap-2 rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground"><ShieldCheck className="size-4 shrink-0" />Le QR prouve que la référence a été signée par Botangi. L’état affiché peut changer si le reçu est annulé ou si la dérogation expire.</p>
          </div>
        )}
        {typeof window !== 'undefined' && ['localhost', '127.0.0.1', '::1'].includes(new URL(getPublicAppOrigin() || window.location.origin).hostname) && <p className="mt-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">Botangi est ouvert sur cette machine avec localhost. Pour scanner les QR depuis un autre téléphone, configurez NEXT_PUBLIC_APP_URL avec l’adresse LAN ou le tunnel Cloudflare, puis redémarrez Next.js.</p>}
      </Section>
    </main>
  )
}

export default function DocumentVerificationPage() {
  return <Suspense><VerificationContent /></Suspense>
}
