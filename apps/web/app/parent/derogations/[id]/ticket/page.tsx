'use client'

import { useParams } from 'next/navigation'
import useSWR from 'swr'
import { QRCodeSVG } from 'qrcode.react'
import { ArrowLeft, Printer } from 'lucide-react'
import Link from 'next/link'
import { PageHeader } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { ErrorState, LoadingBlock } from '@/components/common/states'
import { Button } from '@/components/ui/button'
import { parentService } from '@/features/parent/service'
import { formatDate } from '@/lib/utils/format'
import { getPublicAppOrigin } from '@/lib/config/env'
import { EstablishmentLogo } from '@/components/common/establishment-logo'

const subjects: Record<string, string> = {
  ACCES_COURS: 'Accès aux cours',
  ACCES_EXAMENS: 'Accès aux examens',
  CONSULTATION_BULLETIN: 'Consultation du bulletin',
  GLOBAL: 'Dérogation générale',
}

export default function DerogationTicketPage() {
  const params = useParams<{ id: string }>()
  const { data, error, mutate } = useSWR(params.id ? ['parent-derogation-ticket', params.id] : null, () => parentService.derogationTicket(params.id))

  return (
    <RequirePermission permission="parent.portal">
      <PageHeader title="Billet de dérogation" description="Présentez ce billet à l’établissement. Le QR permet de vérifier son authenticité." actions={<div className="flex gap-2"><Button variant="outline" nativeButton={false} render={<Link href="/parent/derogations" />}><ArrowLeft />Retour</Button><Button onClick={() => window.print()}><Printer />Imprimer ou enregistrer en PDF</Button></div>} />
      {error ? <ErrorState error={error} onRetry={mutate} /> : !data ? <LoadingBlock rows={2} /> : (
        <section className="mx-auto w-full max-w-xl rounded-xl border bg-card p-6 print:max-w-none print:border-0 print:shadow-none">
          <div className="flex flex-col items-center border-b pb-4 text-center text-sm"><EstablishmentLogo name={data.derogation.schoolName} logoUrl={data.derogation.schoolLogoUrl} className="size-16" />{data.derogation.schoolSealUrl && <img src={data.derogation.schoolSealUrl} alt="Cachet officiel" className="mt-2 max-h-16 max-w-32 object-contain" />}<p className="mt-3 text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">Botangi · Billet officiel</p><h2 className="mt-2 text-xl font-semibold">Dérogation approuvée</h2><p className="mt-1 font-medium">{data.derogation.schoolName}</p>{data.derogation.schoolMotto && <p className="mt-1 italic text-muted-foreground">{data.derogation.schoolMotto}</p>}{[data.derogation.schoolEducationDivision, data.derogation.schoolStatutoryTutelle, data.derogation.schoolEducationAuthority, data.derogation.schoolManagementNetwork, data.derogation.schoolAddress, data.derogation.schoolPhone, data.derogation.schoolEmail, data.derogation.schoolHealthZone ? `Zone de santé : ${data.derogation.schoolHealthZone}` : null, data.derogation.schoolApprovalNumber ? `Agrément : ${data.derogation.schoolApprovalNumber}` : null, data.derogation.schoolSecopeNumber ? `SECOPE : ${data.derogation.schoolSecopeNumber}` : null, data.derogation.schoolDirectorName ? `Chef d’établissement : ${data.derogation.schoolDirectorName}` : null].filter(Boolean).map((line) => <p key={line} className="mt-1 text-xs text-muted-foreground">{line}</p>)}</div>
          <dl className="mt-6 grid gap-3 border-y py-5 text-sm sm:grid-cols-2"><div><dt className="text-muted-foreground">Élève</dt><dd className="font-medium">{data.derogation.studentName}</dd></div><div><dt className="text-muted-foreground">Année scolaire</dt><dd className="font-medium">{data.derogation.schoolYearLabel}</dd></div><div><dt className="text-muted-foreground">Objet</dt><dd className="font-medium">{subjects[data.derogation.subject] ?? data.derogation.subject}</dd></div><div><dt className="text-muted-foreground">Valable jusqu’au</dt><dd className="font-medium">{data.derogation.approvedExpiryDate ? formatDate(data.derogation.approvedExpiryDate) : 'Sans date de fin définie'}</dd></div><div className="sm:col-span-2"><dt className="text-muted-foreground">Motif</dt><dd className="mt-1 whitespace-pre-wrap">{data.derogation.reason}</dd></div></dl>
          <div className="mt-5 flex flex-col items-center gap-3"><QRCodeSVG value={data.verificationUrl} size={280} level="L" includeMargin /><p className="font-mono text-xs text-muted-foreground">DER-{data.derogation.id.padStart(6, '0')}</p><p className="text-center text-xs text-muted-foreground">Scannez le QR pour vérifier le statut auprès de Botangi.</p>{typeof window !== 'undefined' && ['localhost', '127.0.0.1', '::1'].includes(new URL(getPublicAppOrigin() || window.location.origin).hostname) && <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs">Pour le scanner avec un autre appareil, ouvrez Botangi via l’adresse LAN ou Cloudflare, ou configurez NEXT_PUBLIC_APP_URL.</p>}</div>
        </section>
      )}
    </RequirePermission>
  )
}
