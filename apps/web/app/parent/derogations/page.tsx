'use client'

import { useState } from 'react'
import Link from 'next/link'
import useSWR from 'swr'
import { FileClock, Printer } from 'lucide-react'
import { PageHeader, Section } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/common/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { parentService, type ParentDerogation } from '@/features/parent/service'
import { useAuth } from '@/lib/auth/auth-context'
import { useAction } from '@/lib/hooks/use-school'
import { formatDate } from '@/lib/utils/format'
import { EstablishmentLogo } from '@/components/common/establishment-logo'

const statusLabels: Record<ParentDerogation['status'], string> = {
  EN_ATTENTE: 'En attente', APPROUVEE: 'Approuvée', REFUSEE: 'Refusée', EXPIREE: 'Expirée', HONOREE: 'Honorée',
}

const subjectLabels: Record<string, string> = {
  ACCES_COURS: 'Accès aux cours', ACCES_EXAMENS: 'Accès aux examens', CONSULTATION_BULLETIN: 'Consultation du bulletin', GLOBAL: 'Dérogation générale',
}

export default function ParentDerogationsPage() {
  const { session } = useAuth()
  const guardianId = session?.guardianId ?? ''
  const children = useSWR(guardianId ? ['parent-children', guardianId] : null, () => parentService.children(guardianId))
  const requests = useSWR(guardianId ? ['parent-derogations', guardianId] : null, () => parentService.derogations())
  const [studentId, setStudentId] = useState('')
  const [subject, setSubject] = useState('ACCES_COURS')
  const [reason, setReason] = useState('')
  const [promisedDate, setPromisedDate] = useState('')
  const [attachment, setAttachment] = useState<File | undefined>()
  const { exec, pending } = useAction()

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!studentId) return
    void exec(async () => {
      await parentService.requestDerogation(studentId, { subject, reason, promisedPaymentDate: promisedDate || undefined, attachment })
      setReason('')
      setPromisedDate('')
      setAttachment(undefined)
      await requests.mutate()
    }, { success: 'La demande a été envoyée à l’établissement.' })
  }

  return (
    <RequirePermission permission="parent.portal">
      <PageHeader title="Dérogations financières" description="Demandez un délai à l’établissement et suivez sa décision pour chacun de vos enfants." />
      <Section title="Faire une demande">
        {children.error ? <ErrorState error={children.error} onRetry={children.mutate} /> : !children.data ? <LoadingBlock rows={2} /> : children.data.length === 0 ? <EmptyState icon={FileClock} title="Aucun enfant associé" /> : (
          <form className="grid gap-4 md:grid-cols-2" onSubmit={submit}>
            <div className="grid gap-2"><Label htmlFor="derogation-student">Enfant et établissement</Label><select id="derogation-student" className="h-10 rounded-md border bg-background px-3 text-sm" value={studentId} onChange={(event) => setStudentId(event.target.value)} required><option value="">Choisir un enfant…</option>{children.data.map((child) => <option key={child.studentId} value={child.studentId}>{child.name} · {child.schoolName}</option>)}</select></div>
            <div className="grid gap-2"><Label htmlFor="derogation-subject">Objet</Label><select id="derogation-subject" className="h-10 rounded-md border bg-background px-3 text-sm" value={subject} onChange={(event) => setSubject(event.target.value)}>{Object.entries(subjectLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
            <div className="grid gap-2"><Label htmlFor="derogation-date">Date à laquelle vous prévoyez de payer</Label><Input id="derogation-date" type="date" value={promisedDate} onChange={(event) => setPromisedDate(event.target.value)} /></div>
            <div className="grid gap-2"><Label htmlFor="derogation-file">Justificatif (facultatif, PDF ou image)</Label><Input id="derogation-file" type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(event) => setAttachment(event.target.files?.[0])} /></div>
            <div className="grid gap-2 md:col-span-2"><Label htmlFor="derogation-reason">Expliquez votre demande</Label><Textarea id="derogation-reason" minLength={10} maxLength={3000} value={reason} onChange={(event) => setReason(event.target.value)} required /></div>
            <Button type="submit" disabled={pending || !studentId} className="md:col-span-2 md:justify-self-end">{pending ? 'Envoi…' : 'Envoyer la demande'}</Button>
          </form>
        )}
      </Section>

      <Section title="Mes demandes">
        {requests.error ? <ErrorState error={requests.error} onRetry={requests.mutate} /> : !requests.data ? <LoadingBlock rows={3} /> : requests.data.length === 0 ? <EmptyState icon={FileClock} title="Aucune demande envoyée" description="Les demandes que vous soumettez apparaîtront ici." /> : (
          <ul className="divide-y">{requests.data.map((item) => <li key={item.id} className="flex flex-col gap-2 py-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex min-w-0 items-start gap-3"><EstablishmentLogo name={item.schoolName} logoUrl={item.schoolLogoUrl} className="size-9" /><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="font-medium">{subjectLabels[item.subject] ?? item.subject}</h3><span className="rounded-full border px-2 py-0.5 text-xs">{statusLabels[item.status]}</span></div><p className="mt-1 text-sm text-muted-foreground">{item.studentName} · {item.schoolName}</p><p className="mt-2 whitespace-pre-wrap text-sm">{item.reason}</p>{item.approvedExpiryDate && <p className="mt-1 text-xs text-muted-foreground">Valable jusqu’au {formatDate(item.approvedExpiryDate)}</p>}{item.decisionComment && <p className="mt-1 text-sm text-muted-foreground">Réponse : {item.decisionComment}</p>}</div></div>
            {item.status === 'APPROUVEE' && <Button variant="outline" nativeButton={false} render={<Link href={`/parent/derogations/${item.id}/ticket`} />}><Printer />Billet QR</Button>}
          </li>)}</ul>
        )}
      </Section>
    </RequirePermission>
  )
}
