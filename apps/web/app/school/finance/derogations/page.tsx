'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { FileClock } from 'lucide-react'
import { PageHeader, Section } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/common/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { financeService } from '@/features/finance/service'
import { specialFinanceService, type SchoolDerogation } from '@/features/finance/special-payments'
import { useAction, useSchool } from '@/lib/hooks/use-school'
import { formatDate } from '@/lib/utils/format'

const subjects = { ACCES_COURS: 'Accès aux cours', ACCES_EXAMENS: 'Accès aux examens', CONSULTATION_BULLETIN: 'Consultation du bulletin', GLOBAL: 'Générale' }
const channels = { GUICHET_PHYSIQUE: 'Guichet', COURRIER_PAPIER: 'Courrier papier', TELEPHONE: 'Téléphone', APP_PARENT: 'Espace parent' }
const statuses: Record<SchoolDerogation['status'], string> = { EN_ATTENTE: 'En attente', APPROUVEE: 'Approuvée', REFUSEE: 'Refusée', EXPIREE: 'Expirée', HONOREE: 'Honorée' }

export default function SchoolDerogationsPage() {
  const { schoolId } = useSchool()
  const balances = useSWR(schoolId ? ['balances', schoolId] : null, () => financeService.balances(schoolId))
  const { data, error, mutate } = useSWR(schoolId ? ['school-derogations', schoolId] : null, () => specialFinanceService.derogations(schoolId))
  const [studentId, setStudentId] = useState('')
  const [channel, setChannel] = useState('GUICHET_PHYSIQUE')
  const [subject, setSubject] = useState('GLOBAL')
  const [reason, setReason] = useState('')
  const [promisedDate, setPromisedDate] = useState('')
  const [expiry, setExpiry] = useState('')
  const [rejectionComment, setRejectionComment] = useState('')
  const { exec, pending } = useAction()

  const createManual = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void exec(async () => {
      await specialFinanceService.createManualDerogation(schoolId, { student_id: studentId, request_channel: channel, subject, reason, promised_payment_date: promisedDate || undefined, approved_expiry_date: expiry || undefined })
      setReason('')
      setPromisedDate('')
      setExpiry('')
      await mutate()
    }, { success: 'La dérogation a été enregistrée et approuvée.' })
  }

  const approve = (item: SchoolDerogation) => void exec(async () => {
    await specialFinanceService.approveDerogation(schoolId, item.id, { approved_expiry_date: expiry || undefined })
    await mutate()
  }, { success: 'La demande est approuvée.' })

  const reject = (item: SchoolDerogation) => void exec(async () => {
    await specialFinanceService.rejectDerogation(schoolId, item.id, rejectionComment)
    setRejectionComment('')
    await mutate()
  }, { success: 'La demande est refusée.' })

  return (
    <RequirePermission permission="finance.view">
      <PageHeader title="Dérogations financières" description="Consultez les demandes des parents, enregistrez celles reçues au bureau et gardez une trace de chaque décision." />
      <Section title="Saisir une demande reçue par l’établissement">
        {balances.error ? <ErrorState error={balances.error} onRetry={balances.mutate} /> : !balances.data ? <LoadingBlock rows={2} /> : (
          <form onSubmit={createManual} className="grid gap-4 md:grid-cols-2">
            <div className="grid gap-2"><Label htmlFor="derogation-student">Élève</Label><select id="derogation-student" className="h-10 rounded-md border bg-background px-3 text-sm" value={studentId} onChange={(event) => setStudentId(event.target.value)} required><option value="">Choisir un élève…</option>{balances.data.map((student) => <option key={student.studentId} value={student.studentId}>{student.name} · {student.className}</option>)}</select></div>
            <div className="grid gap-2"><Label htmlFor="derogation-channel">Canal reçu</Label><select id="derogation-channel" className="h-10 rounded-md border bg-background px-3 text-sm" value={channel} onChange={(event) => setChannel(event.target.value)}>{Object.entries(channels).filter(([value]) => value !== 'APP_PARENT').map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
            <div className="grid gap-2"><Label htmlFor="derogation-subject">Objet</Label><select id="derogation-subject" className="h-10 rounded-md border bg-background px-3 text-sm" value={subject} onChange={(event) => setSubject(event.target.value)}>{Object.entries(subjects).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
            <div className="grid gap-2"><Label htmlFor="derogation-expiry">Date de fin accordée (facultative)</Label><Input id="derogation-expiry" type="date" value={expiry} onChange={(event) => setExpiry(event.target.value)} /></div>
            <div className="grid gap-2"><Label htmlFor="derogation-promise">Date de paiement promise (facultative)</Label><Input id="derogation-promise" type="date" value={promisedDate} onChange={(event) => setPromisedDate(event.target.value)} /></div>
            <div className="grid gap-2 md:col-span-2"><Label htmlFor="derogation-reason">Motif</Label><Textarea id="derogation-reason" minLength={10} maxLength={3000} value={reason} onChange={(event) => setReason(event.target.value)} required /></div>
            <Button type="submit" disabled={pending || !studentId} className="md:col-span-2 md:justify-self-end">Enregistrer et approuver</Button>
          </form>
        )}
      </Section>
      <Section title="Demandes et décisions">
        {error ? <ErrorState error={error} onRetry={mutate} /> : !data ? <LoadingBlock rows={3} /> : data.length === 0 ? <EmptyState icon={FileClock} title="Aucune demande" /> : <ul className="divide-y">{data.map((item) => <li key={item.id} className="flex flex-col gap-3 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-semibold">{item.studentName} · {subjects[item.subject as keyof typeof subjects] ?? item.subject}</h3><p className="text-sm text-muted-foreground">{item.studentMatricule} · Demande reçue par {channels[item.requestChannel as keyof typeof channels] ?? item.requestChannel}{item.requester ? ` · ${item.requester}` : ''}</p></div><span className="rounded-full border px-2 py-1 text-xs">{statuses[item.status]}</span></div>
          <p className="whitespace-pre-wrap text-sm">{item.reason}</p>
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground"><span>Créée le {formatDate(item.createdAt)}</span>{item.promisedPaymentDate && <span>Paiement promis : {formatDate(item.promisedPaymentDate)}</span>}{item.approvedExpiryDate && <span>Fin accordée : {formatDate(item.approvedExpiryDate)}</span>}{item.reviewer && <span>Traitée par {item.reviewer}</span>}</div>
          {item.status === 'EN_ATTENTE' && <div className="flex flex-col gap-2 sm:flex-row sm:items-end"><div className="grid gap-1"><Label htmlFor={`expiry-${item.id}`}>Date de fin accordée</Label><Input id={`expiry-${item.id}`} type="date" value={expiry} onChange={(event) => setExpiry(event.target.value)} /></div><Button disabled={pending} onClick={() => approve(item)}>Approuver</Button><div className="grid min-w-48 flex-1 gap-1"><Label htmlFor={`reject-${item.id}`}>Motif du refus</Label><Input id={`reject-${item.id}`} value={rejectionComment} onChange={(event) => setRejectionComment(event.target.value)} placeholder="Commentaire obligatoire" /></div><Button disabled={pending || rejectionComment.trim().length < 3} variant="outline" onClick={() => reject(item)}>Refuser</Button></div>}
          {item.decisionComment && <p className="text-sm text-muted-foreground">Décision : {item.decisionComment}</p>}
        </li>)}</ul>}
      </Section>
    </RequirePermission>
  )
}
