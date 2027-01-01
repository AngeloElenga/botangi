'use client'

import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import useSWR from 'swr'
import { Banknote, Percent, Plus } from 'lucide-react'
import { PageHeader, Section } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { StatCard, StatGrid } from '@/components/common/stat-card'
import { Status } from '@/components/common/status-badge'
import { ErrorState, LoadingBlock } from '@/components/common/states'
import { DataTable, type Column } from '@/components/tables/data-table'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { financeService, type BalanceRow, type FeeFrequency, type FeePeriodKey, type FeeRow, type FeeTargetInput, type FeeTargetType, type PaymentRow, type StudentFeeChargeRow } from '@/features/finance/service'
import { pedagogyService } from '@/features/pedagogy/service'
import { getClassFullName, studentsService } from '@/features/students/service'
import { tenancyService } from '@/features/tenancy/service'
import { useAction, useSchool } from '@/lib/hooks/use-school'
import { formatDate, formatDateTime, formatMoney, formatPercent } from '@/lib/utils/format'
import { openReceiptWindow } from '@/lib/utils/open-receipt'
import { createIdempotencyKey } from '@/lib/utils/idempotency-key'
import { ReceiptPrintMenu } from '@/components/common/receipt-print-menu'
import type { AcademicStructureNode, Currency, PaymentChannel } from '@/types/domain'

const CHANNEL: Record<PaymentChannel, string> = { especes: 'Espèces', banque: 'Banque', mobile_money: 'Mobile Money' }

function localDateInputValue() {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function normalizeSearch(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr')
}

function roundCurrency(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100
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
  const [discountFor, setDiscountFor] = useState<string | null>(() => params.get('discount') === '1' ? params.get('student') : null)
  const [balanceDetails, setBalanceDetails] = useState<BalanceRow | null>(null)
  const [balanceState, setBalanceState] = useState('all')
  const [balanceClass, setBalanceClass] = useState('all')
  const { exec: receiptAction, pending: receiptPending } = useAction()
  const balances = useSWR(schoolId ? ['balances', schoolId] : null, () => financeService.balances(schoolId))
  const fees = useSWR(schoolId ? ['fees', schoolId] : null, () => financeService.fees(schoolId))
  const payments = useSWR(schoolId ? ['payments', schoolId] : null, () => financeService.payments(schoolId))
  const classes = useSWR(schoolId ? ['classes', schoolId] : null, () => studentsService.classes(schoolId))
  const b = balances.data ?? []
  const amountByCurrency = (field: 'due' | 'paid', currency: Currency) => b
    .reduce((sum, row) => sum + (row.amounts[currency]?.[field] ?? 0), 0)
  const dueUsd = amountByCurrency('due', 'USD')
  const dueCdf = amountByCurrency('due', 'CDF')
  const paidUsd = amountByCurrency('paid', 'USD')
  const paidCdf = amountByCurrency('paid', 'CDF')
  const filteredBalances = b.filter((row) => (balanceState === 'all' || row.state === balanceState) && (balanceClass === 'all' || row.className === balanceClass))
  const hasBalance = (row: BalanceRow) => Object.values(row.amounts).some((amount) => (amount?.balance ?? 0) > 0)
  const amountStack = (row: BalanceRow, field: 'due' | 'paid' | 'balance') => <span className="flex flex-col items-end gap-0.5 font-mono">{(['USD', 'CDF'] as const).filter((currency) => row.amounts[currency]).map((currency) => <span key={currency} className={field === 'balance' && (row.amounts[currency]?.balance ?? 0) > 0 ? 'text-destructive' : undefined}>{formatMoney(row.amounts[currency]![field], currency)}</span>)}</span>
  const amountText = (row: BalanceRow, field: 'due' | 'paid' | 'balance') => (['USD', 'CDF'] as const).filter((currency) => row.amounts[currency]).map((currency) => formatMoney(row.amounts[currency]![field], currency)).join(' · ')

  const balanceCols: Column<BalanceRow>[] = [
    { id: 'name', header: 'Élève', value: (r) => r.name, sortable: true, cell: (r) => <div className="flex flex-col items-start"><button type="button" className="text-left font-medium hover:text-primary hover:underline" onClick={() => setBalanceDetails(r)}>{r.name}</button><span className="font-mono text-xs text-muted-foreground">{r.matricule}</span>{r.parentIsStaff && <span className="mt-1 rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-800">Parent membre du personnel</span>}</div> },
    { id: 'class', header: 'Classe', value: (r) => r.className, sortable: true, cell: (r) => r.className },
    { id: 'due', header: 'Dû (USD / CDF)', align: 'right', value: (r) => amountText(r, 'due'), sortValue: (r) => `${String(Math.round((r.amounts.USD?.due ?? 0) * 100)).padStart(14, '0')}:${String(Math.round((r.amounts.CDF?.due ?? 0) * 100)).padStart(14, '0')}`, sortable: true, hideOnMobile: true, cell: (r) => amountStack(r, 'due') },
    { id: 'paid', header: 'Payé (USD / CDF)', align: 'right', value: (r) => amountText(r, 'paid'), sortValue: (r) => `${String(Math.round((r.amounts.USD?.paid ?? 0) * 100)).padStart(14, '0')}:${String(Math.round((r.amounts.CDF?.paid ?? 0) * 100)).padStart(14, '0')}`, sortable: true, hideOnMobile: true, cell: (r) => amountStack(r, 'paid') },
    { id: 'bal', header: 'Reste (USD / CDF)', align: 'right', value: (r) => amountText(r, 'balance'), sortValue: (r) => `${String(Math.round((r.amounts.USD?.balance ?? 0) * 100)).padStart(14, '0')}:${String(Math.round((r.amounts.CDF?.balance ?? 0) * 100)).padStart(14, '0')}`, sortable: true, cell: (r) => amountStack(r, 'balance') },
    { id: 'state', header: 'Situation', value: (r) => r.state, cell: (r) => <Status value={r.state} /> },
    { id: 'details', header: 'Détails', value: () => '', cell: (r) => <div className="flex flex-wrap gap-1"><Button size="sm" variant="outline" onClick={() => setBalanceDetails(r)}>Ouvrir</Button>{can('finance.collect') && hasBalance(r) && <Button size="sm" variant="outline" onClick={() => setCollectFor(r.studentId)}>Encaisser</Button>}{can('finance.manage') && hasBalance(r) && <Button size="sm" variant="outline" onClick={() => setDiscountFor(r.studentId)}><Percent />{r.parentIsStaff ? 'Proposer une réduction' : 'Réduction'}</Button>}</div> },
  ]
  const feeCols: Column<FeeRow>[] = [
    { id: 'label', header: 'Frais', value: (r) => r.label, sortable: true, cell: (r) => <div className="flex flex-col"><span className="font-medium">{r.label}</span><span className="text-xs text-muted-foreground">{r.categoryLabel} · {r.periodLabel}</span>{r.installments?.length ? <span className="text-xs text-muted-foreground">{r.installments.map((installment) => `${installment.label}${installment.dueDate ? ` · ${installment.dueDate}` : ''}`).join(' | ')}</span> : null}</div> },
    { id: 'classes', header: 'Ciblage', value: (r) => r.classLabels, hideOnMobile: true, cell: (r) => <span className="text-sm text-muted-foreground">{r.classLabels}</span> },
    { id: 'amount', header: 'Montant', align: 'right', value: (r) => r.amount, sortable: true, cell: (r) => <span className="font-mono">{formatMoney(r.amount, r.currency)}</span> },
    { id: 'rate', header: 'Recouvré', align: 'right', value: (r) => (r.expected ? r.collected / r.expected : 0), sortable: true, cell: (r) => <span className="font-mono text-sm">{formatMoney(r.collected, r.currency)} <span className="text-muted-foreground">({formatPercent(r.expected ? (r.collected / r.expected) * 100 : 0, 0)})</span></span> },
  ]
  const paymentCols: Column<PaymentRow>[] = [
    { id: 'receipt', header: 'Reçu', value: (r) => r.receiptNo, sortable: true, cell: (r) => <span className="font-mono text-xs">{r.receiptNo}</span> },
    { id: 'date', header: 'Date', value: (r) => r.date, sortable: true, cell: (r) => <span className="text-sm">{formatDateTime(r.date)}</span> },
    { id: 'student', header: 'Élève et frais réglés', value: (r) => `${r.studentName} ${r.allocations?.map((allocation) => allocation.feeLabel).join(' ') ?? r.feeLabel}`, sortable: true, cell: (r) => <div className="flex flex-col"><span className="font-medium">{r.studentName}</span>{r.allocations?.length ? <span className="text-xs text-muted-foreground">{r.allocations.map((allocation) => `${allocation.feeLabel} · ${formatMoney(allocation.amountApplied, allocation.currencyApplied)}`).join(' | ')}</span> : <span className="text-xs text-muted-foreground">{r.feeLabel}</span>}</div> },
    { id: 'channel', header: 'Canal', value: (r) => r.channel, hideOnMobile: true, cell: (r) => <span className="text-sm">{CHANNEL[r.channel]}</span> },
    { id: 'amount', header: 'Montant reçu', align: 'right', value: (r) => r.amount, sortable: true, cell: (r) => <div className={`flex flex-col text-right font-mono ${r.status === 'annule' ? 'line-through text-muted-foreground' : ''}`}><span>{formatMoney(r.amount, r.currency)}</span>{r.currencyApplied && r.currencyApplied !== r.currency && <span className="text-xs text-muted-foreground">Appliqué : {formatMoney(r.amountApplied ?? 0, r.currencyApplied)}</span>}</div> },
    { id: 'status', header: 'Statut', value: (r) => r.status, cell: (r) => <Status value={r.status} /> },
    { id: 'act', header: 'Actions', value: () => '', cell: (r) => { const receiptAvailable = financeService.receiptUrl(schoolId, r.id) !== null; return <div className="flex flex-wrap items-center gap-1"><ReceiptPrintMenu disabled={!receiptAvailable || receiptPending} onSelect={(format) => void receiptAction(() => openReceiptWindow(() => financeService.downloadReceipt(schoolId, r.id, format)), { success: 'Reçu ouvert.' })} />{can('finance.cancel') && r.status === 'valide' && <Button size="sm" variant="ghost" onClick={() => setCancelling(r)}>Annuler</Button>}</div> } },
  ]

  return (
    <RequirePermission permission="finance.view">
      <PageHeader title="Frais scolaires" description="Les frais et les encaissements gardent leur devise. Les paiements convertis conservent le taux appliqué et un reçu traçable."
        actions={<>
          {can('finance.manage') && <Button variant="outline" onClick={() => setCreatingFee(true)}><Plus />Nouveau frais</Button>}
          {can('finance.collect') && <Button onClick={() => setCollectFor('')}><Banknote />Encaisser</Button>}
        </>} />
      <div className="flex flex-wrap gap-2"><Button variant="outline" nativeButton={false} render={<Link href="/school/finance/derogations" />}>Dérogations financières</Button><Button variant="outline" nativeButton={false} render={<Link href="/school/finance/mobile-money" />}>Paiements Mobile Money</Button></div>
      <SchoolExchangeRatePanel editable={can('finance.manage')} />
      <StatGrid>
        <StatCard label="Attendu" value={<span className="text-base">{formatMoney(dueUsd, 'USD')} · {formatMoney(dueCdf, 'CDF')}</span>} />
        <StatCard label="Encaissé" value={<span className="text-base">{formatMoney(paidUsd, 'USD')} · {formatMoney(paidCdf, 'CDF')}</span>} tone="success" hint="USD et CDF présentés séparément" />
        <StatCard label="Reste à recouvrer" value={<span className="text-base">{formatMoney(dueUsd - paidUsd, 'USD')} · {formatMoney(dueCdf - paidCdf, 'CDF')}</span>} tone="warning" />
        <StatCard label="Élèves non soldés" value={b.filter(hasBalance).length} tone="danger" />
      </StatGrid>
      <Tabs defaultValue="balances">
        <TabsList><TabsTrigger value="balances">Situation des élèves</TabsTrigger><TabsTrigger value="payments">Encaissements</TabsTrigger><TabsTrigger value="fees">Grille des frais</TabsTrigger></TabsList>
        <TabsContent value="balances"><DataTable data={balances.data ? filteredBalances : undefined} isLoading={balances.isLoading} error={balances.error} onRetry={balances.mutate} columns={balanceCols} getRowId={(r) => r.rowId} exportName="situation-frais" printable toolbar={<><Select value={balanceState} onValueChange={(value) => setBalanceState(value ?? 'all')}><SelectTrigger size="sm" className="w-36" aria-label="Filtrer par situation"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Toutes situations</SelectItem><SelectItem value="impaye">Impayés</SelectItem><SelectItem value="partiel">Partiels</SelectItem><SelectItem value="solde">Soldés</SelectItem></SelectContent></Select><Select value={balanceClass} onValueChange={(value) => setBalanceClass(value ?? 'all')}><SelectTrigger size="sm" className="w-44" aria-label="Filtrer par classe"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Toutes les classes</SelectItem>{classes.data?.map((classroom) => <SelectItem key={classroom.id} value={getClassFullName(classroom)}>{getClassFullName(classroom)}</SelectItem>)}</SelectContent></Select></>} /></TabsContent>
        <TabsContent value="payments"><DataTable data={payments.data} isLoading={payments.isLoading} error={payments.error} columns={paymentCols} getRowId={(r) => r.id} exportName="encaissements" printable /></TabsContent>
        <TabsContent value="fees"><DataTable data={fees.data} isLoading={fees.isLoading} error={fees.error} columns={feeCols} getRowId={(r) => r.id} exportName="frais" /></TabsContent>
      </Tabs>
      {collectFor !== null && <CollectDialog initialStudentId={collectFor} onClose={() => setCollectFor(null)} />}
      {discountFor !== null && <DiscountDialog studentId={discountFor} onClose={() => setDiscountFor(null)} />}
      {balanceDetails && <StudentBalanceDrawer student={balanceDetails} canManage={can('finance.manage')} onSuggestDiscount={() => { setDiscountFor(balanceDetails.studentId); setBalanceDetails(null) }} onClose={() => setBalanceDetails(null)} />}
      {creatingFee && <FeeDialog onClose={() => setCreatingFee(false)} />}
      {cancelling && <CancelDialog payment={cancelling} actor={actor} onClose={() => setCancelling(null)} />}
    </RequirePermission>
  )
}

function StudentBalanceDrawer({ student, canManage, onSuggestDiscount, onClose }: { student: BalanceRow; canManage: boolean; onSuggestDiscount: () => void; onClose: () => void }) {
  const { schoolId } = useSchool()
  const { exec, pending } = useAction()
  const charges = useSWR(['charges', schoolId, student.studentId], () => financeService.studentCharges(schoolId, student.studentId))
  const payments = useSWR(['student-payments', schoolId, student.studentId], () => financeService.payments(schoolId, student.studentId))
  const printReceipt = (paymentId: string, format: 'thermal' | 'a4' | 'a5') => exec(() => openReceiptWindow(() => financeService.downloadReceipt(schoolId, paymentId, format)), { success: 'Reçu ouvert.' })

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="fixed inset-y-0 right-0 left-auto top-0 h-dvh w-[min(38rem,100vw)] max-w-none translate-x-0 translate-y-0 gap-0 overflow-y-auto rounded-none border-l p-0 sm:max-w-none">
        <div className="sticky top-0 z-10 border-b bg-popover px-5 py-4 pr-12">
          <DialogHeader><DialogTitle>{student.name}</DialogTitle><DialogDescription>{student.matricule} · {student.className}</DialogDescription></DialogHeader>
          <div className="mt-3 flex flex-wrap gap-2 text-sm">{(['USD', 'CDF'] as const).filter((currency) => student.amounts[currency]).map((currency) => <span key={currency} className="rounded-md border px-2.5 py-1">Reste : <strong className={student.amounts[currency]!.balance > 0 ? 'text-destructive' : 'text-emerald-700'}>{formatMoney(student.amounts[currency]!.balance, currency)}</strong></span>)}</div>
        </div>
        <div className="flex flex-col gap-6 p-5">
          {student.parentIsStaff && canManage && <section className="flex flex-col gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3"><p className="text-sm font-medium">Parent membre du personnel détecté — appliquer une réduction manuelle ?</p><p className="text-xs text-muted-foreground">Botangi ne modifie aucun frais automatiquement. La décision et le montant restent à la charge de l’établissement.</p><Button type="button" size="sm" className="self-start" onClick={onSuggestDiscount}><Percent />Choisir le frais et la remise</Button></section>}
          <section className="flex flex-col gap-3">
            <div><h3 className="font-semibold">Détail des frais</h3><p className="text-xs text-muted-foreground">Le dû correspond au montant après réductions, sans conversion entre devises.</p></div>
            {charges.isLoading ? <LoadingBlock rows={3} /> : charges.error ? <ErrorState error={charges.error} onRetry={() => void charges.mutate()} /> : !charges.data?.length ? <p className="rounded-lg border p-4 text-sm text-muted-foreground">Aucun frais attribué cette année.</p> : <div className="flex flex-col gap-3">{charges.data.map((charge) => <article key={charge.id} className="rounded-lg border p-3"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="font-medium">{charge.label}</p><p className="text-xs text-muted-foreground">{charge.installmentLabel ?? 'Échéance'}{charge.dueDate ? ` · ${formatDate(charge.dueDate)}` : ''}</p></div><span className="shrink-0 font-mono font-medium">Reste {formatMoney(charge.remaining, charge.currency)}</span></div><dl className="mt-3 grid grid-cols-3 gap-2 border-t pt-3 text-xs"><div><dt className="text-muted-foreground">Dû</dt><dd className="font-mono">{formatMoney(Math.max(0, charge.due - charge.discount), charge.currency)}</dd></div><div><dt className="text-muted-foreground">Réduction</dt><dd className="font-mono">{formatMoney(charge.discount, charge.currency)}</dd></div><div><dt className="text-muted-foreground">Payé</dt><dd className="font-mono">{formatMoney(charge.paid, charge.currency)}</dd></div></dl>{charge.discounts.length > 0 && <ul className="mt-3 flex flex-col gap-2 border-t pt-3 text-xs">{charge.discounts.map((adjustment) => <li key={adjustment.id} className="flex flex-col gap-0.5"><span className="font-medium">{adjustment.kind === 'annulation' ? 'Annulation d’une réduction' : adjustment.kind === 'exoneration' ? 'Frais retiré / exonéré' : 'Réduction'} · {formatMoney(adjustment.amount, charge.currency)}</span><span className="text-muted-foreground">{adjustment.reason}{adjustment.recordedAt ? ` · ${formatDateTime(adjustment.recordedAt)}` : ''}</span></li>)}</ul>}</article>)}</div>}
          </section>
          <section className="flex flex-col gap-3">
            <div><h3 className="font-semibold">Reçus de paiement</h3><p className="text-xs text-muted-foreground">Chaque reçu reste lié à son encaissement d’origine.</p></div>
            {payments.isLoading ? <LoadingBlock rows={2} /> : payments.error ? <ErrorState error={payments.error} onRetry={() => void payments.mutate()} /> : !payments.data?.length ? <p className="rounded-lg border p-4 text-sm text-muted-foreground">Aucun paiement enregistré.</p> : <ul className="flex flex-col divide-y rounded-lg border">{payments.data.map((payment) => <li key={payment.id} className="flex flex-wrap items-center justify-between gap-3 p-3"><div className="min-w-0"><p className="font-mono text-sm font-medium">{payment.receiptNo}</p><p className="text-xs text-muted-foreground">{formatDateTime(payment.date)} · {payment.allocations?.map((allocation) => allocation.feeLabel).join(', ') || payment.feeLabel}</p><p className="font-mono text-sm">Reçu : {formatMoney(payment.amount, payment.currency)}</p></div><ReceiptPrintMenu disabled={!financeService.receiptUrl(schoolId, payment.id) || pending} label="Imprimer le reçu" onSelect={(format) => void printReceipt(payment.id, format)} /></li>)}</ul>}
          </section>
        </div>
        <div className="sticky bottom-0 flex justify-end border-t bg-popover p-4"><Button variant="outline" onClick={onClose}>Fermer</Button></div>
      </DialogContent>
    </Dialog>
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
  const cashboxes = useSWR(['cashboxes', schoolId], () => financeService.cashboxes(schoolId))
  const exchangeRates = useSWR(['school-exchange-rates', schoolId], () => financeService.exchangeRates(schoolId))
  const [studentId, setStudentId] = useState(initialStudentId)
  const [selectedClassId, setSelectedClassId] = useState('all')
  const [studentSearch, setStudentSearch] = useState('')
  const charges = useSWR(studentId ? ['charges', schoolId, studentId] : null, () => financeService.studentCharges(schoolId, studentId))
  const [allocationAmounts, setAllocationAmounts] = useState<Record<string, string>>({})
  const [currency, setCurrency] = useState<Currency>('USD')
  const [channel, setChannel] = useState<PaymentChannel>('especes')
  const [cashboxId, setCashboxId] = useState('')
  const [reference, setReference] = useState('')
  const idempotencyKey = useRef<string | null>(null)
  const initializedStudent = useRef(false)
  const initializedAllocationStudent = useRef('')
  const { exec, pending } = useAction()
  useEffect(() => {
    if (initializedStudent.current || !students.data) return
    initializedStudent.current = true
    const initialStudent = students.data.find((student) => student.id === initialStudentId)
    if (initialStudent) setSelectedClassId(initialStudent.classId || 'all')
  }, [students.data, initialStudentId])
  useEffect(() => {
    if (!studentId || !charges.data || initializedAllocationStudent.current === studentId) return
    initializedAllocationStudent.current = studentId
    setAllocationAmounts(Object.fromEntries(charges.data.filter((item) => item.remaining > 0).map((item) => [item.id, item.remaining.toFixed(2)])))
  }, [studentId, charges.data])
  const normalizedSearch = normalizeSearch(studentSearch.trim())
  const visibleStudents = (students.data ?? []).filter((student) => {
    if (student.status !== 'actif') return false
    if (selectedClassId !== 'all' && student.classId !== selectedClassId) return false
    if (!normalizedSearch) return true
    const haystack = normalizeSearch(`${student.lastName} ${student.postName} ${student.firstName} ${student.matricule}`)
    return haystack.includes(normalizedSearch)
  })
  const allocationError = (charges.data ?? []).flatMap((item) => {
    const rawAmount = allocationAmounts[item.id] ?? '0.00'
    const amountApplied = Number(rawAmount)
    if (!rawAmount.trim() || rawAmount === '0' || rawAmount === '0.00') return []
    if (!Number.isFinite(amountApplied) || amountApplied < 0 || /\.\d{3,}/.test(rawAmount)) return [{ label: item.label, message: 'Saisissez un montant positif avec au plus deux décimales.', remaining: item.remaining, currencyApplied: item.currency }]
    if (amountApplied > item.remaining + 0.001) return [{ label: item.label, message: `Le montant dépasse le reste dû de ${formatMoney(item.remaining, item.currency)}.`, remaining: item.remaining, currencyApplied: item.currency }]
    return []
  })[0]
  const allocations = (charges.data ?? []).flatMap((item) => {
    const amountApplied = roundCurrency(Number(allocationAmounts[item.id] ?? 0))
    return amountApplied > 0 ? [{ chargeId: item.id, amountApplied, currencyApplied: item.currency, remaining: item.remaining, label: item.label }] : []
  })
  const needsExchangeRate = allocations.some((item) => item.currencyApplied !== currency)
  const todayRate = exchangeRates.data?.find((rate) => rate.effectiveDate === localDateInputValue())
  const totalByCurrency = allocations.reduce((totals, item) => ({ ...totals, [item.currencyApplied]: (totals[item.currencyApplied] ?? 0) + item.amountApplied }), {} as Partial<Record<Currency, number>>)
  const amount = allocations.length > 0 && (!needsExchangeRate || !!todayRate)
    ? roundCurrency(allocations.reduce((sum, item) => {
      if (item.currencyApplied === currency) return sum + item.amountApplied
      const converted = item.currencyApplied === 'USD' ? item.amountApplied * (todayRate?.cdfPerUsd ?? 0) : item.amountApplied / (todayRate?.cdfPerUsd ?? 1)
      return sum + roundCurrency(converted)
    }, 0))
    : null
  const availableCashboxes = (cashboxes.data ?? []).filter((box) => box.status === 'ouverte' && box.channel === channel && box.currency === currency)
  const groupedClasses = useMemo(() => {
    const groups = new Map<string, NonNullable<typeof classes.data>>()
    for (const classroom of classes.data ?? []) {
      const groupLabel = classroom.groupLabel ?? 'Autres classes'
      groups.set(groupLabel, [...(groups.get(groupLabel) ?? []), classroom])
    }
    return [...groups.entries()]
  }, [classes.data])
  const valid = studentId && allocations.length > 0 && amount !== null && amount > 0 && !allocationError && !!cashboxId && availableCashboxes.some((box) => box.id === cashboxId) && (channel === 'especes' || reference.trim())

  const submit = async () => {
    if (!valid || amount === null) return
    idempotencyKey.current ??= createIdempotencyKey()
    const res = await exec(() => financeService.collect(schoolId, { studentId, allocations: allocations.map(({ chargeId, amountApplied }) => ({ chargeId, amountApplied: roundCurrency(amountApplied) })), amount, currency, channel, cashboxId, idempotencyKey: idempotencyKey.current!, reference: reference || undefined }, actor), { success: 'Paiement enregistré et inscrit dans la caisse.', revalidate: ['balances', 'payments', 'fees', 'charges', 'students', 'cashboxes', 'movements', 'metrics'] })
    if (res) onClose()
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) onClose() }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Encaisser un paiement</DialogTitle><DialogDescription>Recherchez directement un élève par son nom ou son matricule. Le filtre de classe est facultatif; Botangi calcule le total à recevoir et garde le détail des frais réglés.</DialogDescription></DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2"><Label htmlFor="collect-student-search">Rechercher par nom, postnom, prénom ou matricule</Label><Input id="collect-student-search" value={studentSearch} onChange={(event) => setStudentSearch(event.target.value)} placeholder="Ex. KABUYA Aline ou CSB-26-0042" /></div>
          <div className="flex flex-col gap-2"><Label>Classe complète</Label>
            <Select value={selectedClassId} onValueChange={(v) => { setSelectedClassId(v ?? 'all'); setStudentId(''); setAllocationAmounts({}); initializedAllocationStudent.current = ''; idempotencyKey.current = null }}><SelectTrigger className="w-full"><SelectValue placeholder="Toutes les classes" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Toutes les classes</SelectItem>
                {groupedClasses.map(([groupLabel, groupItems]) => <SelectGroup key={groupLabel}><SelectLabel>{groupLabel}</SelectLabel>{groupItems.map((classroom) => <SelectItem key={classroom.id} value={classroom.id}>{getClassFullName(classroom)}</SelectItem>)}</SelectGroup>)}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">Facultatif : choisissez une classe seulement pour réduire la liste des élèves.</p>
            {classes.error && <div className="flex items-center justify-between gap-2 text-xs text-destructive"><span>Impossible de charger les classes.</span><Button type="button" size="sm" variant="outline" disabled={classes.isValidating} onClick={() => void classes.mutate()}>Réessayer</Button></div>}
          </div>
          <div className="flex flex-col gap-2"><Label>Élève</Label>
            <Select value={studentId} onValueChange={(v) => { setStudentId(v ?? ''); setAllocationAmounts({}); initializedAllocationStudent.current = ''; idempotencyKey.current = null }}><SelectTrigger className="w-full"><SelectValue placeholder="Choisir un élève…" /></SelectTrigger>
              <SelectContent>{visibleStudents.map((student) => <SelectItem key={student.id} value={student.id}>{student.lastName} {student.postName} {student.firstName} — {student.className}</SelectItem>)}</SelectContent>
            </Select>
            {visibleStudents.length === 0 && <p className="text-xs text-muted-foreground">Aucun élève actif ne correspond à cette classe et à cette recherche.</p>}
          </div>
          <fieldset className="flex min-w-0 flex-col gap-3 rounded-lg border p-3" disabled={!studentId || charges.isLoading}>
            <legend className="px-1 text-sm font-medium">Frais à régler</legend>
            {!studentId ? <p className="text-sm text-muted-foreground">Choisissez d’abord un élève.</p> : charges.isLoading ? <p className="text-sm text-muted-foreground">Chargement des frais…</p> : (charges.data ?? []).filter((item) => item.remaining > 0).length === 0 ? <p className="text-sm text-muted-foreground">Cet élève n’a aucun solde restant.</p> : <div className="flex flex-col divide-y">{(charges.data ?? []).filter((item) => item.remaining > 0).map((item) => <div key={item.id} className="grid min-w-0 gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_10rem] sm:items-center"><div className="min-w-0"><p className="truncate text-sm font-medium">{item.label}</p><p className="text-xs text-muted-foreground">Reste dû : {formatMoney(item.remaining, item.currency)}</p></div><Input type="number" aria-label={`Montant appliqué à ${item.label}`} inputMode="decimal" min="0" max={item.remaining} step="0.01" value={allocationAmounts[item.id] ?? '0.00'} onChange={(event) => { setAllocationAmounts((current) => ({ ...current, [item.id]: event.target.value })); idempotencyKey.current = null }} /></div>)}</div>}
            {allocationError && <p className="text-xs text-destructive">{allocationError.message} ({allocationError.label}).</p>}
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2"><Label>Devise reçue</Label>
              <Select value={currency} onValueChange={(v) => { setCurrency((v ?? 'USD') as Currency); setCashboxId(''); idempotencyKey.current = null }}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="USD">Dollar américain (USD)</SelectItem><SelectItem value="CDF">Franc congolais (CDF)</SelectItem></SelectContent></Select>
            </div>
            <div className="flex flex-col gap-2"><Label>Montant reçu ({currency})</Label><div className="flex h-10 items-center rounded-md border bg-muted/40 px-3 font-mono text-sm">{amount === null ? 'Taux du jour nécessaire' : formatMoney(amount, currency)}</div><p className="text-xs text-muted-foreground">Total calculé depuis les frais sélectionnés. USD : {formatMoney(totalByCurrency.USD ?? 0, 'USD')} · CDF : {formatMoney(totalByCurrency.CDF ?? 0, 'CDF')}</p></div>
            <div className="flex flex-col gap-2"><Label>Canal</Label>
              <Select value={channel} onValueChange={(v) => { setChannel((v ?? 'especes') as PaymentChannel); setCashboxId(''); idempotencyKey.current = null }}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{Object.entries(CHANNEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-2"><Label>Caisse ({currency} · {CHANNEL[channel]})</Label>
              <Select value={cashboxId} onValueChange={(value) => { setCashboxId(value ?? ''); idempotencyKey.current = null }} disabled={cashboxes.isLoading || availableCashboxes.length === 0}><SelectTrigger className="w-full"><SelectValue placeholder={cashboxes.isLoading ? 'Chargement…' : 'Choisir une caisse ouverte…'} /></SelectTrigger>
                <SelectContent>{availableCashboxes.map((box) => <SelectItem key={box.id} value={box.id}>{box.name} — {formatMoney(box.balance, box.currency)}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            {channel !== 'especes' && <div className="flex flex-col gap-2"><Label htmlFor="pay-ref">Référence de transaction</Label><Input id="pay-ref" value={reference} onChange={(e) => { setReference(e.target.value); idempotencyKey.current = null }} className="font-mono" /></div>}
          </div>
        </div>
        {cashboxes.error && <div className="flex items-center justify-between gap-2 text-xs text-destructive"><span>Impossible de charger les caisses.</span><Button type="button" size="sm" variant="outline" disabled={cashboxes.isValidating} onClick={() => void cashboxes.mutate()}>Réessayer</Button></div>}
        {!cashboxes.isLoading && !cashboxes.error && availableCashboxes.length === 0 && <p className="text-xs text-destructive">Aucune caisse ouverte ne correspond à ce canal et à cette devise. Demandez au gestionnaire d’en créer une ou de l’ouvrir.</p>}
        {needsExchangeRate && <p className={`text-xs ${todayRate ? 'text-muted-foreground' : 'text-destructive'}`}>{todayRate ? `Conversion calculée au taux du jour de l’établissement : 1 USD = ${todayRate.cdfPerUsd.toLocaleString('fr-CD', { minimumFractionDigits: 2, maximumFractionDigits: 6 })} CDF.` : `Aucun taux USD/CDF n’est configuré pour aujourd’hui (${localDateInputValue()}). Enregistrez-le avant de convertir ce paiement.`}</p>}
        {exchangeRates.error && <div className="flex items-center justify-between gap-2 text-xs text-destructive"><span>Impossible de charger le taux de change.</span><Button type="button" size="sm" variant="outline" disabled={exchangeRates.isValidating} onClick={() => void exchangeRates.mutate()}>Réessayer</Button></div>}
        <DialogFooter><Button variant="outline" disabled={pending} onClick={onClose}>Annuler</Button><Button disabled={!valid || pending} onClick={submit}>{pending ? 'Enregistrement…' : `Encaisser ${amount !== null && amount > 0 ? formatMoney(amount, currency) : ''}`}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function DiscountDialog({ studentId, onClose }: { studentId: string; onClose: () => void }) {
  const { schoolId, actor } = useSchool()
  const { exec, pending } = useAction()
  const charges = useSWR(['charges', schoolId, studentId], () => financeService.studentCharges(schoolId, studentId))
  const [chargeId, setChargeId] = useState('')
  const [amount, setAmount] = useState('')
  const [discountMode, setDiscountMode] = useState<'amount' | 'percent'>('amount')
  const [reason, setReason] = useState('')
  const [reversingId, setReversingId] = useState('')
  const [reverseReason, setReverseReason] = useState('')
  const charge = charges.data?.find((item) => item.id === chargeId)

  useEffect(() => {
    if (charges.data?.length && !charges.data.some((item) => item.id === chargeId)) setChargeId(charges.data.find((item) => item.remaining > 0)?.id ?? charges.data[0].id)
  }, [chargeId, charges.data])

  const enteredDiscount = Number(amount)
  const discountAmount = discountMode === 'percent' && charge ? roundCurrency(charge.remaining * enteredDiscount / 100) : enteredDiscount
  const valid = !!charge && Number.isFinite(enteredDiscount) && enteredDiscount > 0
    && (discountMode === 'percent' ? enteredDiscount <= 100 : enteredDiscount <= charge.remaining + 0.001)
    && discountAmount > 0 && discountAmount <= charge.remaining + 0.001
    && (discountMode === 'percent' || !/\.\d{3,}/.test(amount)) && reason.trim().length >= 5

  const addDiscount = async () => {
    if (!charge || !valid) return
    const added = await exec(
      () => financeService.addStudentFeeDiscount(schoolId, charge.id, roundCurrency(discountAmount), reason.trim(), actor),
      { success: 'Réduction enregistrée dans l’historique du frais.', revalidate: ['charges', 'balances', 'fees', 'metrics'] },
    )
    if (added) {
      setAmount('')
      setReason('')
      await charges.mutate()
    }
  }

  const reverseDiscount = async (operation: StudentFeeChargeRow['discounts'][number]) => {
    if (!charge || reverseReason.trim().length < 5) return
    const reversed = await exec(
      () => financeService.reverseStudentFeeDiscount(schoolId, charge.id, operation.id, reverseReason.trim(), actor),
      { success: 'Écriture inverse enregistrée. La réduction initiale reste dans l’historique.', revalidate: ['charges', 'balances', 'fees', 'metrics'] },
    )
    if (reversed) {
      setReversingId('')
      setReverseReason('')
      await charges.mutate()
    }
  }

  const isReversed = (operation: StudentFeeChargeRow['discounts'][number]) => operation.isReversed ?? (charge?.discounts ?? []).some((item) => item.kind === 'annulation' && item.reversalOfId === operation.id)

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) onClose() }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>Réduction / exonération individuelle</DialogTitle><DialogDescription>Choisissez un frais, saisissez le montant accordé et le motif décidé par l’établissement. Une correction ajoute une écriture inverse et conserve l’opération initiale.</DialogDescription></DialogHeader>
        {charges.error ? <div className="flex items-center justify-between gap-2 rounded-md border border-destructive/40 p-3 text-sm text-destructive"><span>Impossible de charger les frais de cet élève.</span><Button type="button" size="sm" variant="outline" disabled={charges.isValidating} onClick={() => void charges.mutate()}>Réessayer</Button></div>
          : charges.isLoading ? <p className="text-sm text-muted-foreground">Chargement des frais…</p>
            : !charges.data?.length ? <p className="rounded-md border p-3 text-sm text-muted-foreground">Aucun frais scolaire n’est affecté à cet élève.</p>
              : <div className="flex min-w-0 flex-col gap-4">
                <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                  <div className="flex min-w-0 flex-col gap-2"><Label>Frais concerné</Label><Select value={chargeId} onValueChange={(value) => { setChargeId(value ?? ''); setAmount(''); setReason(''); setReversingId('') }}><SelectTrigger className="w-full"><SelectValue placeholder="Choisir un frais…" /></SelectTrigger><SelectContent>{charges.data.map((item) => <SelectItem key={item.id} value={item.id}>{item.label} · {formatMoney(item.remaining, item.currency)} restant</SelectItem>)}</SelectContent></Select></div>
                  {charge && <div className="rounded-md bg-muted/40 px-3 py-2 text-sm"><div>Dû : <span className="font-mono">{formatMoney(charge.due, charge.currency)}</span></div><div>Remise nette : <span className="font-mono">{formatMoney(charge.discount, charge.currency)}</span></div><div>Payé : <span className="font-mono">{formatMoney(charge.paid, charge.currency)}</span></div><div>Reste : <span className="font-mono font-semibold">{formatMoney(charge.remaining, charge.currency)}</span></div></div>}
                </div>

                {charge && charge.remaining > 0 && <section className="grid gap-3 rounded-lg border p-3 sm:grid-cols-2">
                  <div className="flex min-w-0 flex-col gap-2"><Label>Type de remise</Label><Select value={discountMode} onValueChange={(value) => { setDiscountMode(value as 'amount' | 'percent'); setAmount('') }}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="amount">Montant fixe</SelectItem><SelectItem value="percent">Pourcentage</SelectItem></SelectContent></Select></div>
                  <div className="flex min-w-0 flex-col gap-2"><Label htmlFor="discount-amount">{discountMode === 'percent' ? 'Pourcentage de remise' : `Montant de la remise (${charge.currency})`}</Label><Input id="discount-amount" type="number" min="0.01" max={discountMode === 'percent' ? 100 : charge.remaining} step="0.01" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} /><p className="text-xs text-muted-foreground">{discountMode === 'percent' ? `Remise calculée : ${formatMoney(discountAmount || 0, charge.currency)} · maximum 100 %.` : `Maximum : ${formatMoney(charge.remaining, charge.currency)}.`}</p></div>
                  <div className="flex min-w-0 flex-col gap-2 sm:col-span-2"><Label htmlFor="discount-reason">Motif de l’établissement</Label><Textarea id="discount-reason" value={reason} onChange={(event) => setReason(event.target.value)} maxLength={1000} placeholder="Ex. Prise en charge décidée par la direction…" /></div>
                  <div className="flex justify-end sm:col-span-2"><Button type="button" disabled={!valid || pending} onClick={() => void addDiscount()}>{pending ? 'Enregistrement…' : 'Enregistrer la réduction'}</Button></div>
                </section>}

                {charge && <section className="flex min-w-0 flex-col gap-2">
                  <h3 className="text-sm font-medium">Historique des remises</h3>
                  {!charge.discounts?.length ? <p className="rounded-md border p-3 text-sm text-muted-foreground">Aucune réduction enregistrée pour ce frais.</p> : <ul className="divide-y rounded-lg border px-3">{charge.discounts.map((operation) => {
                    const originalReversed = operation.kind === 'remise' && isReversed(operation)
                    return <li key={operation.id} className="flex flex-col gap-2 py-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0"><p className="text-sm font-medium">{operation.kind === 'remise' ? originalReversed ? 'Remise annulée' : 'Remise accordée' : 'Annulation par écriture inverse'} · {formatMoney(operation.amount, charge.currency)}</p><p className="text-xs text-muted-foreground">{formatDateTime(operation.recordedAt)} · {operation.recordedBy || 'Responsable de l’établissement'}</p><p className="mt-1 break-words text-sm">{operation.reason}</p></div>
                        {operation.kind === 'remise' && !originalReversed && <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => { setReversingId(operation.id); setReverseReason('') }}>Annuler par écriture inverse</Button>}
                      </div>
                      {reversingId === operation.id && <div className="grid gap-2 rounded-md bg-muted/30 p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end"><div className="flex min-w-0 flex-col gap-2"><Label htmlFor={`reverse-discount-${operation.id}`}>Motif obligatoire de l’annulation</Label><Textarea id={`reverse-discount-${operation.id}`} value={reverseReason} onChange={(event) => setReverseReason(event.target.value)} maxLength={1000} placeholder="Expliquez la correction…" /></div><div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={pending} onClick={() => setReversingId('')}>Retour</Button><Button type="button" variant="destructive" disabled={pending || reverseReason.trim().length < 5} onClick={() => void reverseDiscount(operation)}>Confirmer l’annulation</Button></div></div>}
                    </li>
                  })}</ul>}
                </section>}
              </div>}
        <DialogFooter><Button type="button" variant="outline" disabled={pending} onClick={onClose}>Fermer</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function FeeDialog({ onClose }: { onClose: () => void }) {
  const { schoolId, actor } = useSchool()
  const { exec, pending } = useAction()
  const idempotencyKey = useRef<string | null>(null)
  const categories = useSWR(['fee-categories', schoolId], () => financeService.feeCategories(schoolId))
  const years = useSWR(['school-years', schoolId], () => tenancyService.schoolYears(schoolId))
  const activeYear = years.data?.find((year) => year.isCurrent)
  const periods = useSWR(activeYear ? ['periods', schoolId, activeYear.id] : null, () => pedagogyService.periods(schoolId, activeYear!.id))
  const structure = useSWR(activeYear ? ['academic-structure', schoolId, activeYear.id] : null, () => tenancyService.academicStructure(schoolId, activeYear!.id))
  const classes = useSWR(activeYear ? ['classes', schoolId, activeYear.id] : null, () => studentsService.classes(schoolId, activeYear!.id))
  const [categoryId, setCategoryId] = useState('')
  const [categoryFormOpen, setCategoryFormOpen] = useState(false)
  const [newCategoryName, setNewCategoryName] = useState('')
  const [newCategoryCurrency, setNewCategoryCurrency] = useState<Currency>('USD')
  const [newCategoryRequired, setNewCategoryRequired] = useState(false)
  const [f, setF] = useState({ label: '', amount: '', currency: 'USD' as Currency })
  const [frequency, setFrequency] = useState<FeeFrequency>('annuel')
  const [dueDates, setDueDates] = useState<string[]>([''])
  const [specificPeriodId, setSpecificPeriodId] = useState('')
  const [targetMode, setTargetMode] = useState<'all' | 'specific'>('all')
  const [selectedTargets, setSelectedTargets] = useState<FeeTargetInput[]>([])
  const update = (next: typeof f) => {
    setF(next)
    idempotencyKey.current = null
  }

  useEffect(() => {
    if (!categoryFormOpen && !categoryId && categories.data?.length) setCategoryId(categories.data[0].id)
  }, [categories.data, categoryFormOpen, categoryId])

  const activePeriods = (periods.data ?? []).filter((period) => period.isActive !== false)
  const regime = activeYear?.academicRegime ?? 'semestriel'
  const regularInstallmentPeriods = activePeriods
    .filter((period) => period.type === (frequency === 'trimestriel' ? 'TRIMESTRE' : 'SEMESTRE'))
    .sort((left, right) => left.order - right.order)
    .slice(0, frequency === 'trimestriel' ? 3 : 2)
  const specificPeriods = activePeriods
    .filter((period) => period.type === (regime === 'trimestriel' ? 'TRIMESTRE' : 'SEMESTRE'))
    .sort((left, right) => left.order - right.order)
    .slice(0, regime === 'trimestriel' ? 3 : 2)
  const chosenSpecificPeriod = specificPeriods.find((period) => period.id === specificPeriodId)
  const specificPeriodIndex = specificPeriods.findIndex((period) => period.id === specificPeriodId)
  const periodKey = specificPeriodIndex >= 0
    ? `${regime === 'trimestriel' ? 'T' : 'S'}${specificPeriodIndex + 1}` as FeePeriodKey
    : undefined
  const dueCount = frequency === 'trimestriel' ? 3 : frequency === 'semestriel' ? 2 : 1
  const installmentLabels = frequency === 'trimestriel'
    ? ['Tranche 1 · T1', 'Tranche 2 · T2', 'Tranche 3 · T3']
    : frequency === 'semestriel'
      ? ['Semestre 1 · S1', 'Semestre 2 · S2']
      : [frequency === 'tranche' ? chosenSpecificPeriod?.label ?? 'Tranche spécifique' : 'Paiement unique']

  const structureNodes = structure.data ?? []
  const structurePath = (node: AcademicStructureNode) => {
    const chain = [node]
    let parentId = node.parentId
    while (parentId && chain.length <= structureNodes.length) {
      const parent = structureNodes.find((item) => item.id === parentId)
      if (!parent) break
      chain.unshift(parent)
      parentId = parent.parentId
    }
    return chain.map((item) => item.label).join(' › ')
  }
  const nodeTargets = (kind: 'cycle' | 'option' | 'filiere') => structureNodes
    .filter((node) => node.kind === kind && node.isActive)
    .map((node) => ({ id: node.id, label: structurePath(node) }))
  const targetGroups: { type: FeeTargetType; title: string; items: { id: string; label: string }[] }[] = [
    { type: 'cycle', title: 'Cycles', items: nodeTargets('cycle') },
    { type: 'option', title: 'Options', items: nodeTargets('option') },
    { type: 'filiere', title: 'Filières', items: nodeTargets('filiere') },
    { type: 'class', title: 'Classes', items: (classes.data ?? []).map((classroom) => ({ id: classroom.id, label: getClassFullName(classroom) })) },
  ]
  const targetKey = (target: FeeTargetInput) => `${target.type}:${target.id ?? ''}`
  const toggleTarget = (target: FeeTargetInput, checked: boolean) => {
    const next = new Map(selectedTargets.map((item) => [targetKey(item), item]))
    if (checked) next.set(targetKey(target), target)
    else next.delete(targetKey(target))
    setSelectedTargets([...next.values()])
    idempotencyKey.current = null
  }

  const setFrequencyAndReset = (next: FeeFrequency) => {
    setFrequency(next)
    setDueDates(Array.from({ length: next === 'trimestriel' ? 3 : next === 'semestriel' ? 2 : 1 }, () => ''))
    setSpecificPeriodId('')
    idempotencyKey.current = null
  }

  const selectSpecificPeriod = (id: string) => {
    const period = specificPeriods.find((item) => item.id === id)
    setSpecificPeriodId(id)
    setDueDates([period?.endDate ?? ''])
    idempotencyKey.current = null
  }

  const createCategory = async () => {
    const created = await exec(
      () => financeService.createFeeCategory(schoolId, { name: newCategoryName.trim(), referenceCurrency: newCategoryCurrency, isRequired: newCategoryRequired }),
      { success: 'Catégorie ajoutée.', revalidate: ['fee-categories'] },
    )
    if (!created) return
    setCategoryId(created.id)
    setNewCategoryName('')
    setNewCategoryRequired(false)
    setCategoryFormOpen(false)
    idempotencyKey.current = null
    await categories.mutate()
  }

  const targets: FeeTargetInput[] = targetMode === 'all' ? [{ type: 'all', id: null }] : selectedTargets
  const dueDatesValid = dueDates.length === dueCount && dueDates.every(Boolean)
  const specificPeriodValid = frequency !== 'tranche' || (!!specificPeriodId && !!periodKey)
  const amountValue = Number(f.amount)
  const valid = !!activeYear && !!categoryId && !categoryFormOpen && f.label.trim().length > 0
    && Number.isFinite(amountValue) && amountValue > 0 && dueDatesValid && specificPeriodValid
    && (targetMode === 'all' || selectedTargets.length > 0)

  const submit = async () => {
    if (!valid) return
    idempotencyKey.current ??= createIdempotencyKey()
    const academicPeriodIds = frequency === 'trimestriel' || frequency === 'semestriel'
      ? regularInstallmentPeriods.length === dueCount ? regularInstallmentPeriods.map((period) => period.id) : undefined
      : undefined
    const ok = await exec(() => financeService.createFee(schoolId, {
      categoryId,
      label: f.label.trim(),
      amount: amountValue,
      currency: f.currency,
      frequency,
      ...(frequency === 'tranche' && periodKey ? { periodKey, academicPeriodId: specificPeriodId } : {}),
      academicPeriodIds,
      dueDates,
      targets,
      idempotencyKey: idempotencyKey.current!,
    }, actor), { success: 'Frais créé et appliqué aux élèves concernés.', revalidate: ['fees', 'balances', 'charges', 'metrics'] })
    if (ok) onClose()
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) onClose() }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>Nouveau frais scolaire</DialogTitle><DialogDescription>Le montant est réparti automatiquement entre les échéances. Le frais est affecté uniquement aux élèves correspondant à la cible choisie, y compris les futures inscriptions.</DialogDescription></DialogHeader>
        {years.error && <div className="flex items-center justify-between gap-2 rounded-md border border-destructive/40 p-3 text-sm text-destructive"><span>Impossible de charger l’année scolaire active.</span><Button type="button" size="sm" variant="outline" disabled={years.isValidating} onClick={() => void years.mutate()}>Réessayer</Button></div>}
        {!activeYear && !years.isLoading ? <p className="rounded-md border border-destructive/40 p-3 text-sm text-destructive">Aucune année scolaire active. Activez une année avant de créer des frais.</p> : null}
        <div className="grid min-w-0 gap-4 sm:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-2">
            <Label htmlFor="fee-category">Catégorie</Label>
            <Select value={categoryFormOpen ? '__new__' : categoryId} onValueChange={(value) => {
              if (value === '__new__') { setCategoryFormOpen(true); setCategoryId('') }
              else { setCategoryId(value ?? ''); setCategoryFormOpen(false) }
              idempotencyKey.current = null
            }}>
              <SelectTrigger id="fee-category" className="w-full min-w-0"><SelectValue placeholder={categories.isLoading ? 'Chargement…' : 'Choisir une catégorie…'} /></SelectTrigger>
              <SelectContent>{(categories.data ?? []).map((category) => <SelectItem key={category.id} value={category.id}>{category.label}</SelectItem>)}<SelectItem value="__new__">+ Nouvelle catégorie</SelectItem></SelectContent>
            </Select>
            {categories.error && <div className="flex items-center justify-between gap-2 text-xs text-destructive"><span>Impossible de charger les catégories.</span><Button type="button" size="sm" variant="outline" disabled={categories.isValidating} onClick={() => void categories.mutate()}>Réessayer</Button></div>}
            {categoryFormOpen && <div className="grid gap-2 rounded-md border bg-muted/20 p-3 sm:grid-cols-[minmax(0,1fr)_9rem] sm:items-end">
              <div className="flex min-w-0 flex-col gap-1"><Label htmlFor="fee-new-category">Nom de catégorie</Label><Input id="fee-new-category" value={newCategoryName} maxLength={120} onChange={(event) => setNewCategoryName(event.target.value)} placeholder="Ex. Frais de laboratoire" /></div>
              <div className="flex min-w-0 flex-col gap-1"><Label>Devise de référence</Label><Select value={newCategoryCurrency} onValueChange={(value) => setNewCategoryCurrency((value ?? 'USD') as Currency)}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="USD">USD</SelectItem><SelectItem value="CDF">CDF</SelectItem></SelectContent></Select></div>
              <label className="flex items-center gap-2 text-sm sm:col-span-2"><Checkbox checked={newCategoryRequired} onCheckedChange={(checked) => setNewCategoryRequired(checked === true)} />Frais obligatoire</label>
              <div className="flex justify-end sm:col-span-2"><Button type="button" size="sm" disabled={pending || !activeYear || newCategoryName.trim().length < 2} onClick={() => void createCategory()}>Ajouter la catégorie</Button></div>
            </div>}
          </div>
          <div className="flex min-w-0 flex-col gap-2"><Label htmlFor="fee-label">Libellé affiché</Label><Input id="fee-label" value={f.label} maxLength={160} onChange={(event) => update({ ...f, label: event.target.value })} placeholder="Ex. Minerval 2026–2027" /></div>
          <div className="flex min-w-0 flex-col gap-2"><Label htmlFor="fee-amount">Montant total ({f.currency})</Label><Input id="fee-amount" type="number" min="0.01" step="0.01" inputMode="decimal" value={f.amount} onChange={(event) => update({ ...f, amount: event.target.value })} /><p className="text-xs text-muted-foreground">Réparti en {dueCount} échéance{dueCount > 1 ? 's' : ''}.</p></div>
          <div className="flex min-w-0 flex-col gap-2"><Label>Devise du frais</Label><Select value={f.currency} onValueChange={(value) => update({ ...f, currency: (value ?? 'USD') as Currency })}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="USD">Dollar américain (USD)</SelectItem><SelectItem value="CDF">Franc congolais (CDF)</SelectItem></SelectContent></Select></div>

          <div className="flex min-w-0 flex-col gap-2 sm:col-span-2">
            <Label>Fréquence / échéance</Label>
            <Select value={frequency} onValueChange={(value) => setFrequencyAndReset((value ?? 'annuel') as FeeFrequency)}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="annuel">Annuel · paiement unique</SelectItem>
                <SelectItem value="trimestriel">Trimestriel · 3 tranches (T1, T2, T3)</SelectItem>
                <SelectItem value="semestriel">Semestriel · 2 tranches (S1, S2)</SelectItem>
                <SelectItem value="tranche">Tranche spécifique · choisir une période</SelectItem>
              </SelectContent>
            </Select>
            {frequency === 'tranche' && <div className="flex min-w-0 flex-col gap-2 rounded-md border p-3">
              <Label>Période scolaire active</Label>
              <Select value={specificPeriodId} onValueChange={(value) => selectSpecificPeriod(value ?? '')} disabled={periods.isLoading || specificPeriods.length === 0}>
                <SelectTrigger className="w-full"><SelectValue placeholder={periods.isLoading ? 'Chargement…' : 'Choisir une période…'} /></SelectTrigger>
                <SelectContent>{specificPeriods.map((period) => <SelectItem key={period.id} value={period.id}>{period.label}{period.startDate && period.endDate ? ` · ${period.startDate} – ${period.endDate}` : ''}</SelectItem>)}</SelectContent>
              </Select>
              {periods.error && <div className="flex items-center justify-between gap-2 text-xs text-destructive"><span>Impossible de charger les périodes scolaires.</span><Button type="button" size="sm" variant="outline" disabled={periods.isValidating} onClick={() => void periods.mutate()}>Réessayer</Button></div>}
              {!periods.isLoading && specificPeriods.length === 0 && <p className="text-xs text-destructive">Aucune période de {regime === 'trimestriel' ? 'trimestre' : 'semestre'} active. Générez le calendrier dans « Périodes scolaires ».</p>}
            </div>}
            {frequency !== 'tranche' && (frequency === 'trimestriel' || frequency === 'semestriel') && !periods.isLoading && !periods.error && regularInstallmentPeriods.length !== dueCount && <p className="text-xs text-muted-foreground">Les échéances seront créées avec les dates choisies ci-dessous, sans liaison à un calendrier {frequency === 'trimestriel' ? 'trimestriel' : 'semestriel'} existant.</p>}
          </div>

          <div className="flex min-w-0 flex-col gap-2 sm:col-span-2">
            <Label>Dates limites de paiement</Label>
            <div className="grid gap-3 sm:grid-cols-2">
              {Array.from({ length: dueCount }, (_, index) => <div key={`${frequency}-${index}`} className="flex min-w-0 flex-col gap-1">
                <Label htmlFor={`fee-due-date-${index}`} className="text-xs">{installmentLabels[index]}</Label>
                <Input id={`fee-due-date-${index}`} type="date" min={activeYear?.startDate ?? undefined} max={activeYear?.endDate ?? undefined} value={dueDates[index] ?? ''} onChange={(event) => { const next = [...dueDates]; next[index] = event.target.value; setDueDates(next); idempotencyKey.current = null }} />
              </div>)}
            </div>
          </div>

          <div className="flex min-w-0 flex-col gap-2 sm:col-span-2">
            <Label>Application / ciblage pédagogique <span className="text-destructive">*</span></Label>
            <Select value={targetMode} onValueChange={(value) => { setTargetMode((value ?? 'all') as 'all' | 'specific'); if (value === 'all') setSelectedTargets([]); idempotencyKey.current = null }}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Toute l’école</SelectItem><SelectItem value="specific">Cycles, options, filières ou classes précises</SelectItem></SelectContent>
            </Select>
            {targetMode === 'specific' && <div className="grid gap-2 rounded-md border p-3 sm:grid-cols-2">
              {!activeYear ? <p className="text-sm text-muted-foreground sm:col-span-2">Activez une année scolaire pour charger sa structure.</p> : targetGroups.map((group) => <details key={group.type} className="min-w-0 rounded-md border bg-muted/10 p-2" open={selectedTargets.some((target) => target.type === group.type)}>
                <summary className="cursor-pointer select-none text-sm font-medium">{group.title} <span className="text-xs text-muted-foreground">({selectedTargets.filter((target) => target.type === group.type).length} choisi(s))</span></summary>
                <div className="mt-2 flex max-h-40 min-w-0 flex-col gap-2 overflow-y-auto border-t pt-2">
                  {(group.type === 'class' && classes.isLoading) || (group.type !== 'class' && structure.isLoading) ? <p className="text-xs text-muted-foreground">Chargement…</p> : group.items.length ? group.items.map((item) => {
                    const target = { type: group.type, id: item.id } as FeeTargetInput
                    const checked = selectedTargets.some((selected) => targetKey(selected) === targetKey(target))
                    return <label key={item.id} className="flex min-w-0 cursor-pointer items-start gap-2 text-sm"><Checkbox checked={checked} onCheckedChange={(value) => toggleTarget(target, value === true)} /><span className="min-w-0 break-words">{item.label}</span></label>
                  }) : <p className="text-xs text-muted-foreground">Aucun élément actif.</p>}
                </div>
              </details>)}
              {classes.error && <div className="flex items-center justify-between gap-2 text-xs text-destructive sm:col-span-2"><span>Impossible de charger les classes.</span><Button type="button" size="sm" variant="outline" disabled={classes.isValidating} onClick={() => void classes.mutate()}>Réessayer</Button></div>}
              {structure.error && <div className="flex items-center justify-between gap-2 text-xs text-destructive sm:col-span-2"><span>Impossible de charger la structure pédagogique.</span><Button type="button" size="sm" variant="outline" disabled={structure.isValidating} onClick={() => void structure.mutate()}>Réessayer</Button></div>}
              {targetMode === 'specific' && selectedTargets.length === 0 && <p className="text-xs text-destructive sm:col-span-2">Sélectionnez au moins une cible précise.</p>}
            </div>}
          </div>
        </div>
        <DialogFooter><Button variant="outline" disabled={pending} onClick={onClose}>Annuler</Button><Button disabled={!valid || pending || categories.isLoading || years.isLoading} onClick={() => void submit()}>{pending ? 'Enregistrement…' : 'Créer le frais'}</Button></DialogFooter>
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
