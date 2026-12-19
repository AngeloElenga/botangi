'use client'

import { Suspense, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import useSWR from 'swr'
import { Banknote, Plus } from 'lucide-react'
import { PageHeader, Section } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { StatCard, StatGrid } from '@/components/common/stat-card'
import { Status } from '@/components/common/status-badge'
import { ErrorState, LoadingBlock } from '@/components/common/states'
import { DataTable, type Column } from '@/components/tables/data-table'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { financeService, type BalanceRow, type FeeRow, type PaymentRow } from '@/features/finance/service'
import { studentsService } from '@/features/students/service'
import { useAction, useSchool } from '@/lib/hooks/use-school'
import { formatDateTime, formatMoney, formatPercent } from '@/lib/utils/format'
import type { Currency, PaymentChannel } from '@/types/domain'

const CHANNEL: Record<PaymentChannel, string> = { especes: 'Espèces', banque: 'Banque', mobile_money: 'Mobile Money' }

function localDateInputValue() {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function normalizeSearch(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr')
}

export default function FinancePage() {
  return <Suspense fallback={<LoadingBlock />}><Finance /></Suspense>
}

function Finance() {
  const { schoolId, actor, can } = useSchool()
  const params = useSearchParams()
  const [collectFor, setCollectFor] = useState<string | null>(params.get('collect'))
  const [creatingFee, setCreatingFee] = useState(false)
  const [cancelling, setCancelling] = useState<PaymentRow | null>(null)
  const balances = useSWR(schoolId ? ['balances', schoolId] : null, () => financeService.balances(schoolId))
  const fees = useSWR(schoolId ? ['fees', schoolId] : null, () => financeService.fees(schoolId))
  const payments = useSWR(schoolId ? ['payments', schoolId] : null, () => financeService.payments(schoolId))
  const b = balances.data ?? []
  const amountByCurrency = (field: 'due' | 'paid', currency: Currency) => b
    .filter((row) => row.currency === currency)
    .reduce((sum, row) => sum + row[field], 0)
  const dueUsd = amountByCurrency('due', 'USD')
  const dueCdf = amountByCurrency('due', 'CDF')
  const paidUsd = amountByCurrency('paid', 'USD')
  const paidCdf = amountByCurrency('paid', 'CDF')

  const balanceCols: Column<BalanceRow>[] = [
    { id: 'name', header: 'Élève', value: (r) => r.name, sortable: true, cell: (r) => <div className="flex flex-col"><span className="font-medium">{r.name}</span><span className="font-mono text-xs text-muted-foreground">{r.matricule}</span></div> },
    { id: 'class', header: 'Classe', value: (r) => r.className, sortable: true, cell: (r) => r.className },
    { id: 'currency', header: 'Devise', value: (r) => r.currency, cell: (r) => r.currency },
    { id: 'due', header: 'Dû', align: 'right', value: (r) => r.due, sortable: true, hideOnMobile: true, cell: (r) => <span className="font-mono">{formatMoney(r.due, r.currency)}</span> },
    { id: 'paid', header: 'Payé', align: 'right', value: (r) => r.paid, sortable: true, hideOnMobile: true, cell: (r) => <span className="font-mono">{formatMoney(r.paid, r.currency)}</span> },
    { id: 'bal', header: 'Reste', align: 'right', value: (r) => r.balance, sortable: true, cell: (r) => <span className={`font-mono ${r.balance > 0 ? 'text-destructive' : ''}`}>{formatMoney(r.balance, r.currency)}</span> },
    { id: 'state', header: 'Situation', value: (r) => r.state, cell: (r) => <Status value={r.state} /> },
    ...(can('finance.collect') ? [{ id: 'act', header: '', value: () => '', cell: (r: BalanceRow) => r.balance > 0 && <Button size="sm" variant="outline" onClick={() => setCollectFor(r.studentId)}>Encaisser</Button> }] : []),
  ]
  const feeCols: Column<FeeRow>[] = [
    { id: 'label', header: 'Frais', value: (r) => r.label, sortable: true, cell: (r) => <div className="flex flex-col"><span className="font-medium">{r.label}</span><span className="text-xs text-muted-foreground">{r.categoryLabel} · {r.periodLabel}</span></div> },
    { id: 'classes', header: 'Classes', value: (r) => r.classLabels, hideOnMobile: true, cell: (r) => <span className="text-sm text-muted-foreground">{r.classLabels}</span> },
    { id: 'amount', header: 'Montant', align: 'right', value: (r) => r.amount, sortable: true, cell: (r) => <span className="font-mono">{formatMoney(r.amount, r.currency)}</span> },
    { id: 'rate', header: 'Recouvré', align: 'right', value: (r) => (r.expected ? r.collected / r.expected : 0), sortable: true, cell: (r) => <span className="font-mono text-sm">{formatMoney(r.collected, r.currency)} <span className="text-muted-foreground">({formatPercent(r.expected ? (r.collected / r.expected) * 100 : 0, 0)})</span></span> },
  ]
  const paymentCols: Column<PaymentRow>[] = [
    { id: 'receipt', header: 'Reçu', value: (r) => r.receiptNo, sortable: true, cell: (r) => <span className="font-mono text-xs">{r.receiptNo}</span> },
    { id: 'date', header: 'Date', value: (r) => r.date, sortable: true, cell: (r) => <span className="text-sm">{formatDateTime(r.date)}</span> },
    { id: 'student', header: 'Élève', value: (r) => r.studentName, sortable: true, cell: (r) => <div className="flex flex-col"><span className="font-medium">{r.studentName}</span><span className="text-xs text-muted-foreground">{r.feeLabel}</span></div> },
    { id: 'channel', header: 'Canal', value: (r) => r.channel, hideOnMobile: true, cell: (r) => <span className="text-sm">{CHANNEL[r.channel]}</span> },
    { id: 'amount', header: 'Montant reçu', align: 'right', value: (r) => r.amount, sortable: true, cell: (r) => <div className={`flex flex-col text-right font-mono ${r.status === 'annule' ? 'line-through text-muted-foreground' : ''}`}><span>{formatMoney(r.amount, r.currency)}</span>{r.currencyApplied && r.currencyApplied !== r.currency && <span className="text-xs text-muted-foreground">Appliqué : {formatMoney(r.amountApplied ?? 0, r.currencyApplied)}</span>}</div> },
    { id: 'status', header: 'Statut', value: (r) => r.status, cell: (r) => <Status value={r.status} /> },
    ...(can('finance.cancel') ? [{ id: 'act', header: '', value: () => '', cell: (r: PaymentRow) => r.status === 'valide' && <Button size="sm" variant="ghost" onClick={() => setCancelling(r)}>Annuler</Button> }] : []),
  ]

  return (
    <RequirePermission permission="finance.view">
      <PageHeader title="Frais scolaires" description="Les frais et les encaissements gardent leur devise. Les paiements convertis conservent le taux appliqué et un reçu traçable."
        actions={<>
          {can('finance.manage') && <Button variant="outline" onClick={() => setCreatingFee(true)}><Plus />Nouveau frais</Button>}
          {can('finance.collect') && <Button onClick={() => setCollectFor('')}><Banknote />Encaisser</Button>}
        </>} />
      <SchoolExchangeRatePanel editable={can('finance.manage')} />
      <StatGrid>
        <StatCard label="Attendu" value={<span className="text-base">{formatMoney(dueUsd, 'USD')} · {formatMoney(dueCdf, 'CDF')}</span>} />
        <StatCard label="Encaissé" value={<span className="text-base">{formatMoney(paidUsd, 'USD')} · {formatMoney(paidCdf, 'CDF')}</span>} tone="success" hint="USD et CDF présentés séparément" />
        <StatCard label="Reste à recouvrer" value={<span className="text-base">{formatMoney(dueUsd - paidUsd, 'USD')} · {formatMoney(dueCdf - paidCdf, 'CDF')}</span>} tone="warning" />
        <StatCard label="Élèves non soldés" value={b.filter((r) => r.balance > 0).length} tone="danger" />
      </StatGrid>
      <Tabs defaultValue="balances">
        <TabsList><TabsTrigger value="balances">Situation des élèves</TabsTrigger><TabsTrigger value="payments">Encaissements</TabsTrigger><TabsTrigger value="fees">Grille des frais</TabsTrigger></TabsList>
        <TabsContent value="balances"><DataTable data={balances.data} isLoading={balances.isLoading} error={balances.error} onRetry={balances.mutate} columns={balanceCols} getRowId={(r) => r.rowId} exportName="situation-frais" printable /></TabsContent>
        <TabsContent value="payments"><DataTable data={payments.data} isLoading={payments.isLoading} error={payments.error} columns={paymentCols} getRowId={(r) => r.id} exportName="encaissements" printable /></TabsContent>
        <TabsContent value="fees"><DataTable data={fees.data} isLoading={fees.isLoading} error={fees.error} columns={feeCols} getRowId={(r) => r.id} exportName="frais" /></TabsContent>
      </Tabs>
      {collectFor !== null && <CollectDialog initialStudentId={collectFor} onClose={() => setCollectFor(null)} />}
      {creatingFee && <FeeDialog onClose={() => setCreatingFee(false)} />}
      {cancelling && <CancelDialog payment={cancelling} actor={actor} onClose={() => setCancelling(null)} />}
    </RequirePermission>
  )
}

function SchoolExchangeRatePanel({ editable }: { editable: boolean }) {
  const { schoolId, actor } = useSchool()
  const { data, error, isLoading, mutate } = useSWR(['school-exchange-rates', schoolId], () => financeService.exchangeRates(schoolId))
  const { exec, pending } = useAction()
  const [effectiveDate, setEffectiveDate] = useState(localDateInputValue)
  const [cdfPerUsd, setCdfPerUsd] = useState('')
  const today = localDateInputValue()
  const current = data?.find((rate) => rate.effectiveDate <= today)
  const submit = () => exec(() => financeService.saveExchangeRate(schoolId, { effectiveDate, cdfPerUsd: Number(cdfPerUsd) }, actor), { success: 'Taux de l’établissement enregistré.', revalidate: ['school-exchange-rates'] })

  return (
    <Section title="Taux de change de l’établissement" description="Ce taux appartient à cet établissement. Il est distinct du taux BOTANGI et les règlements conserveront le taux appliqué le jour de l’opération.">
      {error ? <ErrorState error={error} onRetry={mutate} /> : isLoading ? <LoadingBlock /> : (
        <div className="flex flex-col gap-4">
          <div className="rounded-lg border bg-muted/30 p-4">
            {current ? (
              <p className="text-lg font-semibold">1 USD = {current.cdfPerUsd.toLocaleString('fr-CD', { minimumFractionDigits: 2, maximumFractionDigits: 6 })} CDF</p>
            ) : (
              <p className="text-sm font-medium text-warning-foreground">Aucun taux propre à cet établissement n’est encore enregistré. Le taux BOTANGI ne sera pas repris ici.</p>
            )}
            {current && <p className="mt-1 text-xs text-muted-foreground">En vigueur depuis le {current.effectiveDate} · défini par {current.recordedBy || 'un responsable de l’établissement'}</p>}
          </div>
          {editable && (
            <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
              <div className="flex flex-col gap-2"><Label htmlFor="school-rate-date">Date d’application</Label><Input id="school-rate-date" type="date" value={effectiveDate} max={today} onChange={(event) => setEffectiveDate(event.target.value)} /></div>
              <div className="flex flex-col gap-2"><Label htmlFor="school-rate-value">Valeur en CDF pour 1 USD</Label><Input id="school-rate-value" type="number" min="0.01" step="0.01" inputMode="decimal" value={cdfPerUsd} onChange={(event) => setCdfPerUsd(event.target.value)} placeholder="Ex. 2850" /></div>
              <Button disabled={pending || !effectiveDate || !(Number(cdfPerUsd) > 0)} onClick={submit}>Enregistrer le taux</Button>
            </div>
          )}
          {(data?.length ?? 0) > 1 && (
            <ul className="flex flex-col divide-y text-sm">
              {data?.slice(1, 6).map((rate) => <li key={rate.id} className="flex items-center justify-between gap-3 py-2"><span>{rate.effectiveDate}</span><span className="font-mono">1 USD = {rate.cdfPerUsd.toLocaleString('fr-CD', { minimumFractionDigits: 2, maximumFractionDigits: 6 })} CDF</span></li>)}
            </ul>
          )}
        </div>
      )}
    </Section>
  )
}

function CollectDialog({ initialStudentId, onClose }: { initialStudentId: string; onClose: () => void }) {
  const { schoolId, actor } = useSchool()
  const students = useSWR(['students', schoolId], () => studentsService.list(schoolId))
  const classes = useSWR(['classes', schoolId], () => studentsService.classes(schoolId))
  const [studentId, setStudentId] = useState(initialStudentId)
  const [selectedClassId, setSelectedClassId] = useState('all')
  const [studentSearch, setStudentSearch] = useState('')
  const charges = useSWR(studentId ? ['charges', schoolId, studentId] : null, () => financeService.studentCharges(schoolId, studentId))
  const [chargeId, setChargeId] = useState('')
  const [amount, setAmount] = useState('')
  const [currency, setCurrency] = useState<Currency>('USD')
  const [channel, setChannel] = useState<PaymentChannel>('especes')
  const [reference, setReference] = useState('')
  const idempotencyKey = useRef<string | null>(null)
  const initializedStudent = useRef(false)
  const { exec, pending } = useAction()
  useEffect(() => {
    if (initializedStudent.current || !students.data) return
    initializedStudent.current = true
    const initialStudent = students.data.find((student) => student.id === initialStudentId)
    if (initialStudent) setSelectedClassId(initialStudent.classId || 'all')
  }, [students.data, initialStudentId])
  const normalizedSearch = normalizeSearch(studentSearch.trim())
  const visibleStudents = (students.data ?? []).filter((student) => {
    if (student.status !== 'actif') return false
    if (selectedClassId !== 'all' && student.classId !== selectedClassId) return false
    if (!normalizedSearch) return true
    const haystack = normalizeSearch(`${student.lastName} ${student.postName} ${student.firstName} ${student.matricule}`)
    return haystack.includes(normalizedSearch)
  })
  const charge = charges.data?.find((c) => c.id === chargeId)
  const value = Number(amount)
  const amountError = amount && (!(value > 0)
    ? 'Montant invalide.'
    : charge && currency === charge.currency && value > charge.remaining
      ? `Le reste dû est de ${formatMoney(charge.remaining, charge.currency)}.`
      : '')
  const valid = studentId && chargeId && value > 0 && !amountError && (channel === 'especes' || reference.trim())

  const submit = async () => {
    idempotencyKey.current ??= crypto.randomUUID()
    const res = await exec(() => financeService.collect(schoolId, { studentId, chargeId, amount: value, currency, channel, idempotencyKey: idempotencyKey.current!, reference: reference || undefined }, actor), { success: 'Paiement enregistré.', revalidate: ['balances', 'payments', 'fees', 'charges', 'students', 'metrics'] })
    if (res) onClose()
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) onClose() }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Encaisser un paiement</DialogTitle><DialogDescription>Choisissez la classe, retrouvez l’élève, puis indiquez la devise réellement reçue. Le taux du jour est exigé si elle diffère de la devise du frais.</DialogDescription></DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2"><Label>Classe complète</Label>
            <Select value={selectedClassId} onValueChange={(v) => { setSelectedClassId(v ?? 'all'); setStudentId(''); setChargeId(''); setAmount(''); idempotencyKey.current = null }}><SelectTrigger className="w-full"><SelectValue placeholder="Choisir une classe…" /></SelectTrigger>
              <SelectContent><SelectItem value="all">Toutes les classes</SelectItem>{classes.data?.map((classroom) => <SelectItem key={classroom.id} value={classroom.id}>{[classroom.structureLabel, classroom.name].filter(Boolean).join(' · ')}</SelectItem>)}</SelectContent>
            </Select>
            {classes.error && <div className="flex items-center justify-between gap-2 text-xs text-destructive"><span>Impossible de charger les classes.</span><Button type="button" size="sm" variant="outline" disabled={classes.isValidating} onClick={() => void classes.mutate()}>Réessayer</Button></div>}
          </div>
          <div className="flex flex-col gap-2"><Label htmlFor="collect-student-search">Rechercher par nom, postnom, prénom ou matricule</Label><Input id="collect-student-search" value={studentSearch} onChange={(event) => setStudentSearch(event.target.value)} placeholder="Ex. KABUYA Aline ou CSB-26-0042" /></div>
          <div className="flex flex-col gap-2"><Label>Élève</Label>
            <Select value={studentId} onValueChange={(v) => { setStudentId(v ?? ''); setChargeId(''); setAmount(''); idempotencyKey.current = null }}><SelectTrigger className="w-full"><SelectValue placeholder="Choisir un élève…" /></SelectTrigger>
              <SelectContent>{visibleStudents.map((student) => <SelectItem key={student.id} value={student.id}>{student.lastName} {student.postName} {student.firstName} — {student.className}</SelectItem>)}</SelectContent>
            </Select>
            {visibleStudents.length === 0 && <p className="text-xs text-muted-foreground">Aucun élève actif ne correspond à cette classe et à cette recherche.</p>}
          </div>
          <div className="flex flex-col gap-2"><Label>Frais</Label>
            <Select value={chargeId} onValueChange={(v) => { const nextChargeId = v ?? ''; const selected = charges.data?.find((item) => item.id === nextChargeId); setChargeId(nextChargeId); if (selected) { setCurrency(selected.currency); setAmount(String(selected.remaining)) } idempotencyKey.current = null }} disabled={!studentId}><SelectTrigger className="w-full"><SelectValue placeholder="Choisir…" /></SelectTrigger>
              <SelectContent>{charges.data?.map((c) => <SelectItem key={c.id} value={c.id} disabled={c.remaining <= 0}>{c.label} — reste {formatMoney(c.remaining, c.currency)}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2"><Label>Devise reçue</Label>
              <Select value={currency} onValueChange={(v) => { setCurrency((v ?? 'USD') as Currency); setAmount(''); idempotencyKey.current = null }}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="USD">Dollar américain (USD)</SelectItem><SelectItem value="CDF">Franc congolais (CDF)</SelectItem></SelectContent></Select>
            </div>
            <div className="flex flex-col gap-2"><Label htmlFor="pay-amount">Montant reçu ({currency})</Label><Input id="pay-amount" inputMode="decimal" value={amount} onChange={(e) => { setAmount(e.target.value); idempotencyKey.current = null }} aria-invalid={!!amountError} />{amountError && <p className="text-xs text-destructive">{amountError}</p>}</div>
            <div className="flex flex-col gap-2"><Label>Canal</Label>
              <Select value={channel} onValueChange={(v) => { setChannel((v ?? 'especes') as PaymentChannel); idempotencyKey.current = null }}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{Object.entries(CHANNEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            {channel !== 'especes' && <div className="flex flex-col gap-2"><Label htmlFor="pay-ref">Référence de transaction</Label><Input id="pay-ref" value={reference} onChange={(e) => { setReference(e.target.value); idempotencyKey.current = null }} className="font-mono" /></div>}
          </div>
        </div>
        {charge && currency !== charge.currency && <p className="text-xs text-muted-foreground">Le montant appliqué au frais sera calculé par Laravel au taux daté de cet établissement.</p>}
        <DialogFooter><Button variant="outline" disabled={pending} onClick={onClose}>Annuler</Button><Button disabled={!valid || pending} onClick={submit}>Encaisser {value > 0 ? formatMoney(value, currency) : ''}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function FeeDialog({ onClose }: { onClose: () => void }) {
  const { schoolId, actor } = useSchool()
  const { exec, pending } = useAction()
  const idempotencyKey = useRef<string | null>(null)
  const [f, setF] = useState({ categoryLabel: '', label: '', amount: '', currency: 'USD' as Currency, periodLabel: 'Annuel' })
  const valid = f.categoryLabel.trim() && f.label.trim() && Number(f.amount) > 0
  const update = (next: typeof f) => {
    setF(next)
    idempotencyKey.current = null
  }
  const submit = async () => {
    idempotencyKey.current ??= crypto.randomUUID()
    const ok = await exec(() => financeService.createFee(schoolId, { ...f, categoryLabel: f.categoryLabel.trim(), label: f.label.trim(), periodLabel: f.periodLabel.trim(), amount: Number(f.amount), idempotencyKey: idempotencyKey.current! }, actor), { success: 'Frais créé et appliqué aux élèves inscrits.', revalidate: ['fees', 'balances', 'charges', 'metrics'] })
    if (ok) onClose()
  }
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) onClose() }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Nouveau frais</DialogTitle><DialogDescription>Rattaché à l’année scolaire active et appliqué aux élèves actuellement inscrits. Les nouvelles inscriptions recevront aussi ce frais.</DialogDescription></DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2"><Label htmlFor="fee-category">Catégorie</Label>
            <Input id="fee-category" value={f.categoryLabel} onChange={(event) => update({ ...f, categoryLabel: event.target.value })} placeholder="Ex. Inscription, minerval, transport" />
          </div>
          <div className="flex flex-col gap-2"><Label htmlFor="fee-period">Période</Label><Input id="fee-period" value={f.periodLabel} onChange={(e) => update({ ...f, periodLabel: e.target.value })} /></div>
          <div className="flex flex-col gap-2 sm:col-span-2"><Label htmlFor="fee-label">Libellé</Label><Input id="fee-label" value={f.label} onChange={(e) => update({ ...f, label: e.target.value })} /></div>
          <div className="flex flex-col gap-2"><Label htmlFor="fee-amount">Montant ({f.currency})</Label><Input id="fee-amount" inputMode="decimal" value={f.amount} onChange={(e) => update({ ...f, amount: e.target.value })} /></div>
          <div className="flex flex-col gap-2"><Label>Devise du frais</Label>
            <Select value={f.currency} onValueChange={(value) => update({ ...f, currency: (value ?? 'USD') as Currency })}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="USD">Dollar américain (USD)</SelectItem><SelectItem value="CDF">Franc congolais (CDF)</SelectItem></SelectContent></Select>
          </div>
        </div>
        <DialogFooter><Button variant="outline" disabled={pending} onClick={onClose}>Annuler</Button><Button disabled={!valid || pending} onClick={submit}>Créer</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function CancelDialog({ payment, actor, onClose }: { payment: PaymentRow; actor: string; onClose: () => void }) {
  const { schoolId } = useSchool()
  const { exec, pending } = useAction()
  const [reason, setReason] = useState('')
  const submit = async () => {
    const ok = await exec(() => financeService.cancelPayment(schoolId, payment.id, reason, actor), { success: 'Paiement annulé.', revalidate: ['balances', 'payments', 'fees', 'cashboxes', 'movements', 'metrics'] })
    if (ok !== undefined) onClose()
  }
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) onClose() }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Annuler le reçu {payment.receiptNo}</DialogTitle><DialogDescription>{formatMoney(payment.amount, payment.currency)} — {payment.studentName}. Le paiement restera dans l’historique avec son motif et ne comptera plus dans le solde.</DialogDescription></DialogHeader>
        <div className="flex flex-col gap-2"><Label htmlFor="cancel-reason">Motif (obligatoire)</Label><Textarea id="cancel-reason" value={reason} onChange={(e) => setReason(e.target.value)} /></div>
        <DialogFooter><Button variant="outline" disabled={pending} onClick={onClose}>Retour</Button><Button variant="destructive" disabled={reason.trim().length < 5 || pending} onClick={submit}>Confirmer l&apos;annulation</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
