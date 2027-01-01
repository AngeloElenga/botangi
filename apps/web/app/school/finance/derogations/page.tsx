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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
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
          <form onSubmit={createManual} className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="grid min-w-0 gap-2">
              <Label htmlFor="derogation-student">Élève</Label>
              <Select value={studentId} onValueChange={setStudentId}>
                <SelectTrigger id="derogation-student" className="w-full min-w-0"><SelectValue placeholder="Choisir un élève…" /></SelectTrigger>
                <SelectContent>
                  {balances.data.map((student) => <SelectItem key={student.studentId} value={student.studentId}>{student.name} · {student.className}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid min-w-0 gap-2">
              <Label htmlFor="derogation-channel">Canal reçu</Label>
              <Select value={channel} onValueChange={setChannel}>
                <SelectTrigger id="derogation-channel" className="w-full min-w-0"><SelectValue /></SelectTrigger>
                <SelectContent>{Object.entries(channels).filter(([value]) => value !== 'APP_PARENT').map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid min-w-0 gap-2">
              <Label htmlFor="derogation-subject">Objet</Label>
              <Select value={subject} onValueChange={setSubject}>
                <SelectTrigger id="derogation-subject" className="w-full min-w-0"><SelectValue /></SelectTrigger>
                <SelectContent>{Object.entries(subjects).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid min-w-0 gap-2">
              <Label htmlFor="derogation-expiry">Date de fin accordée (facultative)</Label>
              <Input id="derogation-expiry" className="w-full min-w-0" type="date" value={expiry} onChange={(event) => setExpiry(event.target.value)} />
            </div>
            <div className="grid min-w-0 gap-2">
              <Label htmlFor="derogation-promise">Date de paiement promise (facultative)</Label>
              <Input id="derogation-promise" className="w-full min-w-0" type="date" value={promisedDate} onChange={(event) => setPromisedDate(event.target.value)} />
            </div>
            <div className="grid min-w-0 gap-2 md:col-span-2">
              <Label htmlFor="derogation-reason">Motif</Label>
              <Textarea id="derogation-reason" className="w-full min-w-0" minLength={10} maxLength={3000} value={reason} onChange={(event) => setReason(event.target.value)} required />
            </div>
            <Button type="submit" disabled={pending || !studentId} className="w-full md:col-span-2 md:w-auto md:justify-self-end">Enregistrer et approuver</Button>
          </form>
        )}
      </Section>
      <Section title="Demandes et décisions">
        {error ? <ErrorState error={error} onRetry={mutate} /> : !data ? <LoadingBlock rows={3} /> : data.length === 0 ? <EmptyState icon={FileClock} title="Aucune demande" /> : <ul className="divide-y">{data.map((item) => <li key={item.id} className="flex min-w-0 flex-col gap-3 py-4">
          <div className="flex min-w-0 flex-wrap items-start justify-between gap-2"><div className="min-w-0 flex-1"><h3 className="break-words font-semibold">{item.studentName} · {subjects[item.subject as keyof typeof subjects] ?? item.subject}</h3><p className="break-words text-sm text-muted-foreground">{item.studentMatricule} · Demande reçue par {channels[item.requestChannel as keyof typeof channels] ?? item.requestChannel}{item.requester ? ` · ${item.requester}` : ''}</p></div><span className="shrink-0 rounded-full border px-2 py-1 text-xs">{statuses[item.status]}</span></div>
          <p className="whitespace-pre-wrap text-sm">{item.reason}</p>
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground"><span>Créée le {formatDate(item.createdAt)}</span>{item.promisedPaymentDate && <span>Paiement promis : {formatDate(item.promisedPaymentDate)}</span>}{item.approvedExpiryDate && <span>Fin accordée : {formatDate(item.approvedExpiryDate)}</span>}{item.reviewer && <span>Traitée par {item.reviewer}</span>}</div>
          {item.status === 'EN_ATTENTE' && <div className="grid min-w-0 gap-3 rounded-lg border bg-muted/20 p-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] sm:items-end"><div className="grid min-w-0 gap-1"><Label htmlFor={`expiry-${item.id}`}>Date de fin accordée</Label><Input id={`expiry-${item.id}`} className="w-full min-w-0" type="date" value={expiry} onChange={(event) => setExpiry(event.target.value)} /></div><Button className="w-full sm:w-auto" disabled={pending} onClick={() => approve(item)}>Approuver</Button><div className="grid min-w-0 gap-1"><Label htmlFor={`reject-${item.id}`}>Motif du refus</Label><Input id={`reject-${item.id}`} className="w-full min-w-0" value={rejectionComment} onChange={(event) => setRejectionComment(event.target.value)} placeholder="Commentaire obligatoire" /></div><Button className="w-full sm:w-auto" disabled={pending || rejectionComment.trim().length < 3} variant="outline" onClick={() => reject(item)}>Refuser</Button></div>}
          {item.decisionComment && <p className="text-sm text-muted-foreground">Décision : {item.decisionComment}</p>}
        </li>)}</ul>}
      </Section>
    </RequirePermission>
  )
}
