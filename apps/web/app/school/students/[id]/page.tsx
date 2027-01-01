'use client'

import { use, useState } from 'react'
import Link from 'next/link'
import useSWR from 'swr'
import { ArrowLeft, ArrowRightLeft, Ban, Pencil, Percent, Phone } from 'lucide-react'
import { PageHeader, Section } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { Status, StatusBadge } from '@/components/common/status-badge'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/common/states'
import { StatCard, StatGrid } from '@/components/common/stat-card'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { getClassFullName, studentsService, type StudentUpdateInput } from '@/features/students/service'
import { financeService, type PaymentRow, type StudentFeeChargeRow } from '@/features/finance/service'
import { useAction, useSchool } from '@/lib/hooks/use-school'
import { formatDate, formatDateTime, formatMoney, formatPercent } from '@/lib/utils/format'
import { openReceiptWindow } from '@/lib/utils/open-receipt'
import { ReceiptPrintMenu } from '@/components/common/receipt-print-menu'
import type { Student, StudentStatus } from '@/types/domain'

const RELATION: Record<string, string> = { pere: 'Père', mere: 'Mère', tuteur: 'Tuteur', autre: 'Autre' }
const ENROLL: Record<string, string> = { inscription: 'Inscription', reinscription: 'Réinscription', transfert_entrant: 'Transfert entrant', changement_classe: 'Changement de classe' }

export default function StudentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const { schoolId, can } = useSchool()
  const { data, error, isLoading, mutate } = useSWR(schoolId ? ['students', schoolId, id] : null, () => studentsService.get(schoolId, id))
  const charges = useSWR(schoolId && can('finance.view') ? ['charges', schoolId, id] : null, () => financeService.studentCharges(schoolId, id))
  const payments = useSWR(schoolId && can('finance.view') ? ['student-payments', schoolId, id] : null, () => financeService.payments(schoolId, id))
  const [dialog, setDialog] = useState<'identity' | 'class' | 'status' | null>(null)
  const [chargeToRemove, setChargeToRemove] = useState<StudentFeeChargeRow | null>(null)

  if (error) return <ErrorState error={error} onRetry={mutate} />
  if (isLoading || !data) return <LoadingBlock rows={6} />
  const s = data.student
  const att = data.attendance.filter((a) => a.sessionId === 'journee')
  const ok = att.filter((a) => a.status === 'present' || a.status === 'retard').length
  const chargeRows = charges.data ?? []
  const balanceByCurrency = chargeRows.reduce((totals, charge) => {
    totals[charge.currency] = (totals[charge.currency] ?? 0) + charge.remaining
    return totals
  }, {} as Partial<Record<'USD' | 'CDF', number>>)
  const hasDue = Object.values(balanceByCurrency).some((amount) => (amount ?? 0) > 0)

  return (
    <RequirePermission permission="students.view">
      <Button variant="ghost" size="sm" className="self-start" nativeButton={false} render={<Link href="/school/students" />}><ArrowLeft />Élèves</Button>
      <PageHeader
        title={`${s.lastName} ${s.postName} ${s.firstName}`}
        description={`Matricule ${s.matricule} · ${data.className} · inscrit le ${formatDate(s.enrolledAt)}`}
        actions={can('students.manage') && (
          <>
            <Button variant="outline" onClick={() => setDialog('identity')}><Pencil />Modifier les informations</Button>
            <Button variant="outline" onClick={() => setDialog('class')}><ArrowRightLeft />Changer de classe</Button>
            <Button variant="outline" onClick={() => setDialog('status')}><Ban />Statut</Button>
          </>
        )}
      />
      <StatGrid>
        <StatCard label="Statut" value={<Status value={s.status} />} />
        <StatCard label="Présence" value={formatPercent(att.length ? (ok / att.length) * 100 : NaN)} hint={`${att.filter((a) => a.status === 'absent').length} absences sur ${att.length} jours`} tone="success" />
        <StatCard label="Retards" value={att.filter((a) => a.status === 'retard').length} tone="warning" />
        {can('finance.view') && <StatCard label="Solde dû" value={charges.isLoading ? 'Chargement…' : charges.error ? 'Erreur de chargement' : <span className="flex flex-col text-sm">{formatMoney(balanceByCurrency.USD ?? 0, 'USD')}<span className="text-muted-foreground">{formatMoney(balanceByCurrency.CDF ?? 0, 'CDF')}</span></span>} hint={charges.error ? 'Réessayez pour charger les frais.' : undefined} tone={charges.error ? 'warning' : hasDue ? 'danger' : 'success'} />}
      </StatGrid>
      <Tabs defaultValue="identity">
        <TabsList className="flex-wrap">
          <TabsTrigger value="identity">Identité</TabsTrigger>
          <TabsTrigger value="guardians">Parents</TabsTrigger>
          <TabsTrigger value="attendance">Présences</TabsTrigger>
          {can('finance.view') && <TabsTrigger value="finance">Frais</TabsTrigger>}
          <TabsTrigger value="history">Parcours</TabsTrigger>
        </TabsList>
        <TabsContent value="identity">
          <Section title="Identité">
            <dl className="grid gap-4 text-sm sm:grid-cols-3">
              <Item label="Sexe" value={s.gender === 'F' ? 'Féminin' : 'Masculin'} />
              <Item label="Né(e) le" value={`${formatDate(s.birthDate)} à ${s.birthPlace || '—'}`} />
              <Item label="Numéro officiel d’État" value={s.officialStateId || 'Pas encore attribué'} />
              <Item label="Adresse" value={s.address || '—'} />
            </dl>
          </Section>
        </TabsContent>
        <TabsContent value="guardians">
          <Section title="Parents et tuteurs">
            {data.guardians.length === 0 ? <EmptyState title="Aucun parent lié" /> : (
              <ul className="grid gap-3 sm:grid-cols-2">
                {data.guardians.map((g) => (
                  <li key={g.id} className="flex flex-col gap-1 rounded-lg border p-4">
                    <div className="flex items-center justify-between gap-2"><span className="font-medium">{g.fullName}</span>{g.isPrimary && <StatusBadge tone="primary">Principal</StatusBadge>}</div>
                    <span className="text-sm text-muted-foreground">{RELATION[g.relation]}{g.profession ? ` · ${g.profession}` : ''}</span>
                    <a href={`tel:${g.phone.replace(/\s/g, '')}`} className="flex items-center gap-1.5 font-mono text-sm text-primary"><Phone className="size-3.5" />{g.phone}</a>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </TabsContent>
        <TabsContent value="attendance">
          <Section title="Présences récentes">
            <Table>
              <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Statut</TableHead><TableHead>Justification</TableHead><TableHead>Motif</TableHead></TableRow></TableHeader>
              <TableBody>
                {[...att].reverse().map((a) => (
                  <TableRow key={a.id}><TableCell>{formatDate(a.date)}</TableCell><TableCell><Status value={a.status} /></TableCell><TableCell>{a.justification === 'aucune' ? '—' : <Status value={a.justification} />}</TableCell><TableCell className="text-muted-foreground">{a.reason ?? '—'}</TableCell></TableRow>
                ))}
              </TableBody>
            </Table>
          </Section>
        </TabsContent>
        {can('finance.view') && (
          <TabsContent value="finance">
            <Section title="Frais scolaires" actions={can('finance.collect') && <Button size="sm" nativeButton={false} render={<Link href={`/school/finance?collect=${s.id}`} />}>Encaisser</Button>}>
              {s.parentIsStaff && can('finance.manage') && <div className="mb-4 flex flex-col gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-sm font-medium">Parent membre du personnel détecté — appliquer une réduction manuelle ?</p><p className="text-xs text-muted-foreground">Aucune réduction n’est appliquée automatiquement. Choisissez vous-même le frais et le montant ou pourcentage.</p></div><Button size="sm" variant="outline" nativeButton={false} render={<Link href={`/school/finance?student=${encodeURIComponent(s.id)}&discount=1`} />}><Percent />Examiner une réduction</Button></div>}
              {charges.isLoading ? <LoadingBlock rows={3} /> : charges.error ? <ErrorState error={charges.error} onRetry={() => void charges.mutate()} /> : chargeRows.length === 0 ? <EmptyState title="Aucun frais affecté pour l’année scolaire active" description="Les frais configurés pour la classe de l’élève apparaîtront ici." /> : (
                <Table>
                  <TableHeader><TableRow><TableHead>Frais et échéance</TableHead><TableHead className="text-right">Dû</TableHead><TableHead className="text-right">Payé</TableHead><TableHead className="text-right">Reste</TableHead>{can('finance.manage') && <TableHead>Action</TableHead>}</TableRow></TableHeader>
                  <TableBody>
                    {chargeRows.map((charge) => {
                      const due = Math.max(0, charge.due - charge.discount)
                      return <TableRow key={charge.id}><TableCell className="min-w-48"><span className="font-medium">{charge.label}</span>{charge.installmentLabel && <span className="block text-xs text-muted-foreground">{charge.installmentLabel}{charge.dueDate ? ` · échéance ${formatDate(charge.dueDate)}` : ''}</span>}{charge.discounts.length > 0 && <ul className="mt-1 flex flex-col gap-1 text-xs text-muted-foreground">{charge.discounts.map((discount) => <li key={discount.id}><span className="font-medium">{discount.kind === 'annulation' ? 'Annulation' : discount.kind === 'exoneration' ? 'Retrait / exonération' : 'Réduction'} · {formatMoney(discount.amount, charge.currency)}</span> — {discount.reason}{discount.recordedAt ? ` · ${formatDateTime(discount.recordedAt)}` : ''}</li>)}</ul>}</TableCell><TableCell className="text-right font-mono">{formatMoney(due, charge.currency)}</TableCell><TableCell className="text-right font-mono">{formatMoney(charge.paid, charge.currency)}</TableCell><TableCell className="text-right font-mono">{formatMoney(charge.remaining, charge.currency)}</TableCell>{can('finance.manage') && <TableCell>{charge.paid === 0 && charge.remaining > 0 && <Button size="sm" variant="outline" onClick={() => setChargeToRemove(charge)}>Retirer / exonérer</Button>}</TableCell>}</TableRow>
                    })}
                  </TableBody>
                </Table>
              )}
            </Section>
            <Section title="Historique des paiements et reçus" description="Les reçus validés restent consultables après l’encaissement.">
              {payments.isLoading ? <LoadingBlock rows={2} /> : payments.error ? <ErrorState error={payments.error} onRetry={() => void payments.mutate()} /> : !payments.data?.length ? <EmptyState title="Aucun paiement enregistré" description="Les paiements encaissés pour cet élève apparaîtront ici." /> : <div className="flex flex-col divide-y rounded-lg border">{payments.data.map((payment) => <StudentPaymentItem key={payment.id} payment={payment} schoolId={schoolId} />)}</div>}
            </Section>
          </TabsContent>
        )}
        <TabsContent value="history">
          <Section title="Parcours scolaire">
            <ol className="flex flex-col gap-3 border-l pl-4">
              {data.enrollments.map((e) => (
                <li key={e.id} className="flex flex-col"><span className="text-sm font-medium">{ENROLL[e.type]} — {e.className}</span><span className="text-xs text-muted-foreground">{formatDate(e.date)}{e.note ? ` · ${e.note}` : ''}</span></li>
              ))}
            </ol>
          </Section>
        </TabsContent>
      </Tabs>
      {dialog === 'identity' && <EditStudentDialog student={s} onClose={() => setDialog(null)} onSaved={() => mutate()} />}
      {dialog === 'class' && <ChangeClassDialog studentId={s.id} currentClassId={s.classId} onClose={() => setDialog(null)} />}
      {dialog === 'status' && <StatusDialog studentId={s.id} current={s.status} onClose={() => setDialog(null)} />}
      {chargeToRemove && <RemoveStudentChargeDialog charge={chargeToRemove} studentName={`${s.lastName} ${s.postName} ${s.firstName}`} onClose={() => setChargeToRemove(null)} />}
    </RequirePermission>
  )
}

function EditStudentDialog({ student, onClose, onSaved }: { student: Student; onClose: () => void; onSaved: () => Promise<unknown> }) {
  const { schoolId } = useSchool()
  const { exec, pending } = useAction()
  const [form, setForm] = useState<StudentUpdateInput>({
    lastName: student.lastName,
    postName: student.postName,
    firstName: student.firstName,
    gender: student.gender,
    birthDate: student.birthDate,
    birthPlace: student.birthPlace,
    address: student.address,
    officialStateId: student.officialStateId ?? '',
  })

  const set = (field: keyof StudentUpdateInput) => (event: React.ChangeEvent<HTMLInputElement>) => {
    setForm((current) => ({ ...current, [field]: event.target.value }))
  }

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const updated = await exec(
      () => studentsService.update(schoolId, student.id, form),
      { success: 'Informations de l’élève mises à jour.', revalidate: ['students', 'guardians', 'metrics'] },
    )
    if (updated) {
      await onSaved()
      onClose()
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) onClose() }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Modifier les informations de l’élève</DialogTitle>
          <DialogDescription>Le matricule interne et l’historique des inscriptions restent inchangés.</DialogDescription>
        </DialogHeader>
        <form id="edit-student-form" onSubmit={(event) => void submit(event)} className="grid min-w-0 gap-4 sm:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-2"><Label htmlFor="edit-student-last-name">Nom</Label><Input id="edit-student-last-name" required maxLength={120} value={form.lastName} onChange={set('lastName')} className="uppercase" /></div>
          <div className="flex min-w-0 flex-col gap-2"><Label htmlFor="edit-student-post-name">Post-nom</Label><Input id="edit-student-post-name" maxLength={120} value={form.postName} onChange={set('postName')} className="uppercase" /></div>
          <div className="flex min-w-0 flex-col gap-2"><Label htmlFor="edit-student-first-name">Prénom</Label><Input id="edit-student-first-name" required maxLength={120} value={form.firstName} onChange={set('firstName')} /></div>
          <div className="flex min-w-0 flex-col gap-2">
            <Label>Sexe</Label>
            <Select value={form.gender} onValueChange={(value) => setForm((current) => ({ ...current, gender: (value ?? current.gender) as StudentUpdateInput['gender'] }))}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="F">Féminin</SelectItem><SelectItem value="M">Masculin</SelectItem></SelectContent>
            </Select>
          </div>
          <div className="flex min-w-0 flex-col gap-2"><Label htmlFor="edit-student-birth-date">Date de naissance</Label><Input id="edit-student-birth-date" required type="date" value={form.birthDate} onChange={set('birthDate')} /></div>
          <div className="flex min-w-0 flex-col gap-2"><Label htmlFor="edit-student-birth-place">Lieu de naissance</Label><Input id="edit-student-birth-place" maxLength={255} value={form.birthPlace} onChange={set('birthPlace')} /></div>
          <div className="flex min-w-0 flex-col gap-2 sm:col-span-2"><Label htmlFor="edit-student-address">Adresse</Label><Input id="edit-student-address" maxLength={255} value={form.address} onChange={set('address')} /></div>
          <div className="flex min-w-0 flex-col gap-2 sm:col-span-2"><Label htmlFor="edit-student-official-id">Numéro officiel d’État</Label><Input id="edit-student-official-id" maxLength={64} value={form.officialStateId ?? ''} onChange={set('officialStateId')} placeholder="TENAFEP, TENASOSP, EXETAT, ESU…" /></div>
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={pending} onClick={onClose}>Annuler</Button>
          <Button type="submit" form="edit-student-form" disabled={pending || !form.lastName.trim() || !form.firstName.trim() || !form.birthDate}>{pending ? 'Enregistrement…' : 'Enregistrer'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Item({ label, value }: { label: string; value: string }) {
  return <div className="flex flex-col gap-1"><dt className="text-xs uppercase tracking-wide text-muted-foreground">{label}</dt><dd>{value}</dd></div>
}

function StudentPaymentItem({ payment, schoolId }: { payment: PaymentRow; schoolId: string }) {
  const receiptAvailable = financeService.receiptUrl(schoolId, payment.id) !== null
  const { exec, pending } = useAction()
  const print = (format: 'thermal' | 'a4' | 'a5') => exec(() => openReceiptWindow(() => financeService.downloadReceipt(schoolId, payment.id, format)), { success: 'Reçu ouvert.' })
  return <div className="flex flex-wrap items-center justify-between gap-3 p-3"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><span className="font-mono text-sm font-medium">{payment.receiptNo}</span><Status value={payment.status} /></div><p className="mt-1 text-xs text-muted-foreground">{formatDateTime(payment.date)} · {payment.allocations?.map((allocation) => allocation.feeLabel).join(', ') || payment.feeLabel}</p><p className="mt-1 font-mono text-sm">Encaissé : {formatMoney(payment.amount, payment.currency)}</p></div><ReceiptPrintMenu disabled={!receiptAvailable || pending} label="Imprimer le reçu" onSelect={(format) => void print(format)} /></div>
}

function RemoveStudentChargeDialog({ charge, studentName, onClose }: { charge: StudentFeeChargeRow; studentName: string; onClose: () => void }) {
  const { schoolId, actor } = useSchool()
  const { exec, pending } = useAction()
  const [reason, setReason] = useState('')
  const submit = async () => {
    if (reason.trim().length < 3) return
    const removed = await exec(() => financeService.removeStudentCharge(schoolId, charge.id, reason, actor), {
      success: 'Le frais a été retiré avec une écriture traçable.',
      revalidate: ['charges', 'balances', 'fees', 'students', 'student-payments'],
    })
    if (removed) onClose()
  }
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) onClose() }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Retirer ou exonérer ce frais</DialogTitle><DialogDescription>{charge.label} · {studentName}. Cette action est réservée à un frais sans paiement et sera inscrite dans l’historique financier.</DialogDescription></DialogHeader>
        <div className="rounded-lg bg-muted/40 p-3 text-sm">Solde concerné : <strong className="font-mono">{formatMoney(charge.remaining, charge.currency)}</strong></div>
        <div className="flex flex-col gap-2"><Label htmlFor="remove-student-fee-reason">Motif obligatoire</Label><Textarea id="remove-student-fee-reason" value={reason} onChange={(event) => setReason(event.target.value)} maxLength={1000} placeholder="Ex. Frais technique attribué par erreur à un élève du primaire" /></div>
        <DialogFooter><Button variant="outline" disabled={pending} onClick={onClose}>Annuler</Button><Button variant="destructive" disabled={pending || reason.trim().length < 3} onClick={submit}>{pending ? 'Enregistrement…' : 'Confirmer le retrait'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ChangeClassDialog({ studentId, currentClassId, onClose }: { studentId: string; currentClassId: string; onClose: () => void }) {
  const { schoolId } = useSchool()
  const classes = useSWR(['classes', schoolId], () => studentsService.classes(schoolId))
  const { exec, pending } = useAction()
  const [classId, setClassId] = useState('')
  const [note, setNote] = useState('')
  const submit = async () => {
    const ok = await exec(() => studentsService.changeClass(schoolId, studentId, classId, note), { success: 'Classe modifiée.', revalidate: ['students', 'classes'] })
    if (ok) onClose()
  }
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) onClose() }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Changer de classe</DialogTitle><DialogDescription>Les frais déjà payés sont conservés ; l&apos;historique est tracé.</DialogDescription></DialogHeader>
        <div className="flex flex-col gap-2"><Label>Nouvelle classe</Label>
          <Select value={classId} onValueChange={(v) => setClassId(v ?? "")}><SelectTrigger className="w-full"><SelectValue placeholder="Choisir…" /></SelectTrigger>
            <SelectContent>{classes.data?.filter((c) => c.id !== currentClassId).map((c) => <SelectItem key={c.id} value={c.id}>{getClassFullName(c)}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-2"><Label htmlFor="cc-note">Motif</Label><Textarea id="cc-note" value={note} onChange={(e) => setNote(e.target.value)} /></div>
        <DialogFooter><Button variant="outline" disabled={pending} onClick={onClose}>Annuler</Button><Button disabled={!classId || pending} onClick={submit}>Confirmer</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function StatusDialog({ studentId, current, onClose }: { studentId: string; current: StudentStatus; onClose: () => void }) {
  const { schoolId } = useSchool()
  const { exec, pending } = useAction()
  const [status, setStatus] = useState<StudentStatus>(current)
  const [reason, setReason] = useState('')
  const submit = async () => {
    const ok = await exec(() => studentsService.setStatus(schoolId, studentId, status, reason), { success: 'Statut mis à jour.', revalidate: ['students', 'metrics'] })
    if (ok) onClose()
  }
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) onClose() }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Modifier le statut</DialogTitle><DialogDescription>Un élève radié ou transféré n&apos;apparaît plus dans les appels.</DialogDescription></DialogHeader>
        <div className="flex flex-col gap-2"><Label>Statut</Label>
          <Select value={status} onValueChange={(v) => setStatus(v as StudentStatus)}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="actif">Actif</SelectItem><SelectItem value="suspendu">Suspendu</SelectItem><SelectItem value="transfere">Transféré</SelectItem><SelectItem value="radie">Radié</SelectItem></SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-2"><Label htmlFor="st-reason">Motif (obligatoire)</Label><Textarea id="st-reason" value={reason} onChange={(e) => setReason(e.target.value)} /></div>
        <DialogFooter><Button variant="outline" disabled={pending} onClick={onClose}>Annuler</Button><Button disabled={status === current || reason.trim().length < 3 || pending} onClick={submit}>Enregistrer</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
