'use client'

import { useEffect, useRef, useState } from 'react'
import useSWR from 'swr'
import { Download, Plus, Printer, Trash2 } from 'lucide-react'
import { PageHeader } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { StatCard, StatGrid } from '@/components/common/stat-card'
import { Status } from '@/components/common/status-badge'
import { DataTable, type Column } from '@/components/tables/data-table'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Progress } from '@/components/ui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { financeService, type ExpenseRow } from '@/features/finance/service'
import { useAction, useSchool } from '@/lib/hooks/use-school'
import { formatDate, formatDateTime, formatMoney } from '@/lib/utils/format'
import { createIdempotencyKey } from '@/lib/utils/idempotency-key'
import { openReceiptWindow } from '@/lib/utils/open-receipt'
import type { Currency, ExpenseCategory } from '@/types/domain'

type CategoryDialogState = { mode: 'create' } | { mode: 'edit' | 'delete'; category: ExpenseCategory }

export default function ExpensesPage() {
  const { schoolId, can } = useSchool()
  const expenses = useSWR(schoolId ? ['expenses', schoolId] : null, () => financeService.expenses(schoolId))
  const categories = useSWR(schoolId ? ['expense-categories', schoolId] : null, () => financeService.expenseCategories(schoolId))
  const [creating, setCreating] = useState(false)
  const [categoryDialog, setCategoryDialog] = useState<CategoryDialogState | null>(null)
  const [selected, setSelected] = useState<ExpenseRow | null>(null)
  const rows = expenses.data ?? []
  const month = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Kinshasa' }).slice(0, 7)
  const monthRows = rows.filter((expense) => expense.date.startsWith(month) && ['approuvee', 'partiellement_payee', 'payee'].includes(expense.status))
  const activeCategories = categories.data ?? []
  const byCurrency = (currency: Currency, select: (expense: ExpenseRow) => number) =>
    monthRows.filter((expense) => expense.currency === currency).reduce((sum, expense) => sum + select(expense), 0)

  const columns: Column<ExpenseRow>[] = [
    { id: 'ref', header: 'Référence', value: (row) => row.reference, sortable: true, cell: (row) => <button type="button" onClick={() => setSelected(row)} className="font-mono text-xs text-primary hover:underline">{row.reference}</button> },
    { id: 'date', header: 'Date', value: (row) => row.date, sortable: true, cell: (row) => formatDate(row.date) },
    { id: 'desc', header: 'Description', value: (row) => row.description, cell: (row) => <div className="flex flex-col"><span className="font-medium">{row.description}</span><span className="text-xs text-muted-foreground">{row.categoryLabel} · {row.beneficiary}</span></div> },
    { id: 'amount', header: 'Montant', align: 'right', value: (row) => row.amount, sortable: true, cell: (row) => <span className="font-mono">{formatMoney(row.amount, row.currency)}</span> },
    { id: 'paid', header: 'Payé', align: 'right', value: (row) => row.paidAmount, hideOnMobile: true, cell: (row) => <span className="font-mono text-sm">{formatMoney(row.paidAmount, row.currency)}</span> },
    { id: 'status', header: 'Statut', value: (row) => row.status, cell: (row) => <Status value={row.status} /> },
  ]

  return (
    <RequirePermission permission="expenses.view">
      <PageHeader
        title="Dépenses"
        description="Soumettez une dépense, faites-la approuver, puis enregistrez chaque décaissement dans sa caisse et sa devise."
        actions={(
          <div className="flex flex-wrap gap-2">
            {can('expenses.create') && <Button variant="outline" onClick={() => setCategoryDialog({ mode: 'create' })}><Plus />Nouvelle rubrique</Button>}
            {can('expenses.create') && <Button onClick={() => setCreating(true)}><Plus />Nouvelle dépense</Button>}
          </div>
        )}
      />
      <StatGrid>
        <StatCard label="Dépenses approuvées — USD" value={formatMoney(byCurrency('USD', (expense) => expense.amount), 'USD')} />
        <StatCard label="Dépenses approuvées — CDF" value={formatMoney(byCurrency('CDF', (expense) => expense.amount), 'CDF')} />
        <StatCard label="En attente d’approbation" value={rows.filter((expense) => expense.status === 'en_attente').length} tone="warning" />
        <StatCard label="Reste à payer — USD" value={formatMoney(rows.filter((expense) => expense.currency === 'USD' && ['approuvee', 'partiellement_payee'].includes(expense.status)).reduce((sum, expense) => sum + expense.amount - expense.paidAmount, 0), 'USD')} tone="danger" />
        <StatCard label="Reste à payer — CDF" value={formatMoney(rows.filter((expense) => expense.currency === 'CDF' && ['approuvee', 'partiellement_payee'].includes(expense.status)).reduce((sum, expense) => sum + expense.amount - expense.paidAmount, 0), 'CDF')} tone="danger" />
      </StatGrid>
      {activeCategories.length > 0 && (
        <section aria-label="Budgets mensuels par rubrique et par devise" className="flex flex-col gap-3 rounded-lg border bg-card p-4">
          <h2 className="text-sm font-semibold">Budgets mensuels par rubrique</h2>
          <p className="text-xs text-muted-foreground">Les brouillons et les dépenses en attente ne consomment pas le budget affiché. « Engagé » correspond aux dépenses approuvées; « payé » correspond aux sorties déjà passées en caisse.</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {activeCategories.map((category) => {
              const usdSpent = monthRows.filter((expense) => expense.categoryId === category.id && expense.currency === 'USD').reduce((sum, expense) => sum + expense.amount, 0)
              const cdfSpent = monthRows.filter((expense) => expense.categoryId === category.id && expense.currency === 'CDF').reduce((sum, expense) => sum + expense.amount, 0)
              const usdPaid = monthRows.filter((expense) => expense.categoryId === category.id && expense.currency === 'USD').reduce((sum, expense) => sum + expense.paidAmount, 0)
              const cdfPaid = monthRows.filter((expense) => expense.categoryId === category.id && expense.currency === 'CDF').reduce((sum, expense) => sum + expense.paidAmount, 0)
              const usdRatio = category.monthlyBudgetUsd > 0 ? usdSpent / category.monthlyBudgetUsd * 100 : 0
              const cdfRatio = category.monthlyBudgetCdf > 0 ? cdfSpent / category.monthlyBudgetCdf * 100 : 0

              return (
                <div key={category.id} className="flex flex-col gap-2 rounded-md border p-3">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="font-medium">{category.label}</span>
                    {can('settings.manage') && <div className="flex shrink-0 items-center gap-1"><Button type="button" size="sm" variant="outline" className="border-primary/30 bg-primary/5 text-primary hover:bg-primary hover:text-primary-foreground" onClick={() => setCategoryDialog({ mode: 'edit', category })}>Modifier</Button><Button type="button" size="sm" variant="ghost" className="text-destructive hover:bg-destructive/10 hover:text-destructive" aria-label={`Supprimer la rubrique ${category.label}`} title="Supprimer la rubrique" onClick={() => setCategoryDialog({ mode: 'delete', category })}><Trash2 /><span className="sr-only">Supprimer</span></Button></div>}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs"><span>Engagé USD</span><span className="font-mono">{formatMoney(usdSpent, 'USD')} / {formatMoney(category.monthlyBudgetUsd, 'USD')}</span></div>
                  <Progress value={Math.min(100, usdRatio)} className="h-1.5" aria-label={`Budget USD ${category.label}`} />
                  <p className="text-xs text-muted-foreground">Payé USD : {formatMoney(usdPaid, 'USD')}</p>
                  <div className="flex items-center justify-between gap-2 text-xs"><span>Engagé CDF</span><span className="font-mono">{formatMoney(cdfSpent, 'CDF')} / {formatMoney(category.monthlyBudgetCdf, 'CDF')}</span></div>
                  <Progress value={Math.min(100, cdfRatio)} className="h-1.5" aria-label={`Budget CDF ${category.label}`} />
                  <p className="text-xs text-muted-foreground">Payé CDF : {formatMoney(cdfPaid, 'CDF')}</p>
                </div>
              )
            })}
          </div>
        </section>
      )}
      <DataTable data={rows} isLoading={expenses.isLoading} error={expenses.error} onRetry={expenses.mutate} columns={columns} getRowId={(row) => row.id} exportName="depenses" printable />
      {creating && <CreateDialog categories={activeCategories} onClose={() => setCreating(false)} />}
      {categoryDialog && <ExpenseCategoryDialog state={categoryDialog} onClose={() => setCategoryDialog(null)} />}
      {selected && <ExpenseDialog key={selected.id} expense={rows.find((expense) => expense.id === selected.id) ?? selected} onClose={() => setSelected(null)} />}
    </RequirePermission>
  )
}

function ExpenseCategoryDialog({ state, onClose }: { state: CategoryDialogState; onClose: () => void }) {
  const { schoolId, actor } = useSchool()
  const { exec, pending } = useAction()
  const category = state.mode === 'create' ? null : state.category
  const [name, setName] = useState(category?.label ?? '')
  const [budgetUsd, setBudgetUsd] = useState(String(category?.monthlyBudgetUsd ?? 0))
  const [budgetCdf, setBudgetCdf] = useState(String(category?.monthlyBudgetCdf ?? 0))
  const validBudgets = Number.isFinite(Number(budgetUsd)) && Number(budgetUsd) >= 0 && Number.isFinite(Number(budgetCdf)) && Number(budgetCdf) >= 0
  const save = async () => {
    const result = state.mode === 'create'
      ? await exec(() => financeService.createExpenseCategory(schoolId, { name, monthlyBudgetUsd: Number(budgetUsd), monthlyBudgetCdf: Number(budgetCdf) }, actor), { success: 'Rubrique de dépense créée.', revalidate: ['expense-categories'] })
      : await exec(() => financeService.updateExpenseCategory(schoolId, state.category.id, { name, monthlyBudgetUsd: Number(budgetUsd), monthlyBudgetCdf: Number(budgetCdf) }), { success: 'Rubrique et budgets mis à jour.', revalidate: ['expense-categories', 'expenses'] })

    if (result) onClose()
  }
  const remove = async () => {
    if (!category) return
    const result = await exec(() => financeService.deleteExpenseCategory(schoolId, category.id, actor), {
      success: 'Rubrique supprimée de la liste active. Les dépenses déjà enregistrées sont conservées.',
      revalidate: ['expense-categories', 'expenses'],
    })
    if (result) onClose()
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) onClose() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{state.mode === 'create' ? 'Nouvelle rubrique de dépense' : state.mode === 'edit' ? `Modifier la rubrique — ${state.category.label}` : `Supprimer la rubrique — ${state.category.label}`}</DialogTitle>
          <DialogDescription>{state.mode === 'delete' ? 'La rubrique disparaîtra des choix futurs. Les dépenses et rapports déjà enregistrés gardent leur historique.' : 'Les budgets USD et CDF restent séparés; aucune conversion ne les additionne.'}</DialogDescription>
        </DialogHeader>
        {state.mode === 'delete' ? <p className="rounded-lg border border-destructive/25 bg-destructive/5 p-3 text-sm">Confirmer la suppression de « {state.category.label} » ? Cette action désactive la rubrique sans effacer ses anciennes dépenses.</p> : <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2 sm:col-span-2"><Label htmlFor="expense-category-name">Nom de la rubrique</Label><Input id="expense-category-name" required minLength={2} maxLength={120} value={name} onChange={(event) => setName(event.target.value)} /></div>
          <div className="flex flex-col gap-2"><Label htmlFor="expense-budget-usd">Budget mensuel USD</Label><Input id="expense-budget-usd" type="number" min="0" step="0.01" value={budgetUsd} onChange={(event) => setBudgetUsd(event.target.value)} /></div>
          <div className="flex flex-col gap-2"><Label htmlFor="expense-budget-cdf">Budget mensuel CDF</Label><Input id="expense-budget-cdf" type="number" min="0" step="0.01" value={budgetCdf} onChange={(event) => setBudgetCdf(event.target.value)} /></div>
        </div>}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={pending} onClick={onClose}>Annuler</Button>
          {state.mode === 'delete' ? <Button type="button" variant="outline" className="border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive" disabled={pending} onClick={() => void remove()}>{pending ? 'Suppression…' : 'Supprimer la rubrique'}</Button> : <Button type="button" disabled={pending || !validBudgets || name.trim().length < 2} onClick={() => void save()}>{pending ? 'Enregistrement…' : 'Enregistrer'}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function CreateDialog({ categories, onClose }: { categories: ExpenseCategory[]; onClose: () => void }) {
  const { schoolId, actor } = useSchool()
  const { exec, pending } = useAction()
  const [f, setF] = useState({ categoryId: '', description: '', beneficiary: '', amount: '', currency: 'USD' as Currency, date: new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Kinshasa' }), attachment: null as File | null })
  const valid = f.categoryId && f.description.trim() && f.beneficiary.trim() && Number(f.amount) > 0 && Number.isFinite(Number(f.amount))
  const submit = async (submitNow: boolean) => {
    const ok = await exec(() => financeService.createExpense(schoolId, { ...f, amount: Number(f.amount) }, submitNow, actor), { success: submitNow ? 'Dépense soumise.' : 'Brouillon enregistré.', revalidate: ['expenses'] })
    if (ok) onClose()
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) onClose() }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Nouvelle dépense</DialogTitle><DialogDescription>La pièce justificative est stockée dans l’espace privé de Botangi. Le paiement sera inscrit dans une caisse de la devise choisie.</DialogDescription></DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2"><Label>Rubrique</Label>
            <Select value={f.categoryId} onValueChange={(value) => setF({ ...f, categoryId: value ?? '' })}><SelectTrigger className="w-full"><SelectValue placeholder="Choisir…" /></SelectTrigger><SelectContent>{categories.map((category) => <SelectItem key={category.id} value={category.id}>{category.label}</SelectItem>)}</SelectContent></Select>
          </div>
          <div className="flex flex-col gap-2"><Label htmlFor="expense-date">Date</Label><Input id="expense-date" type="date" value={f.date} onChange={(event) => setF({ ...f, date: event.target.value })} /></div>
          <div className="flex flex-col gap-2 sm:col-span-2"><Label htmlFor="expense-description">Description</Label><Input id="expense-description" value={f.description} onChange={(event) => setF({ ...f, description: event.target.value })} /></div>
          <div className="flex flex-col gap-2"><Label htmlFor="expense-beneficiary">Bénéficiaire</Label><Input id="expense-beneficiary" value={f.beneficiary} onChange={(event) => setF({ ...f, beneficiary: event.target.value })} /></div>
          <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-2">
            <div className="flex flex-col gap-2"><Label htmlFor="expense-amount">Montant ({f.currency})</Label><Input id="expense-amount" type="number" min="0.01" step="0.01" inputMode="decimal" value={f.amount} onChange={(event) => setF({ ...f, amount: event.target.value })} /></div>
            <div className="flex flex-col gap-2"><Label>Devise</Label><Select value={f.currency} onValueChange={(value) => setF({ ...f, currency: (value ?? 'USD') as Currency })}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="USD">USD</SelectItem><SelectItem value="CDF">CDF</SelectItem></SelectContent></Select></div>
          </div>
          <div className="flex flex-col gap-2 sm:col-span-2"><Label htmlFor="expense-file">Pièce justificative (PDF, JPG ou PNG, 10 Mo maximum)</Label><Input id="expense-file" type="file" accept="application/pdf,image/jpeg,image/png" onChange={(event) => setF({ ...f, attachment: event.target.files?.[0] ?? null })} /></div>
        </div>
        <DialogFooter><Button type="button" variant="outline" disabled={!valid || pending} onClick={() => void submit(false)}>Brouillon</Button><Button type="button" disabled={!valid || pending} onClick={() => void submit(true)}>{pending ? 'Enregistrement…' : 'Soumettre'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ExpenseDialog({ expense, onClose }: { expense: ExpenseRow; onClose: () => void }) {
  const { schoolId, actor, can } = useSchool()
  const boxes = useSWR(['cashboxes', schoolId], () => financeService.cashboxes(schoolId))
  const exchangeRates = useSWR(['school-exchange-rates', schoolId], () => financeService.exchangeRates(schoolId))
  const categories = useSWR(['expense-categories', schoolId], () => financeService.expenseCategories(schoolId))
  const { exec, pending } = useAction()
  const [note, setNote] = useState('')
  const [editing, setEditing] = useState(false)
  const [editForm, setEditForm] = useState({ categoryId: expense.categoryId, description: expense.description, beneficiary: expense.beneficiary, amount: String(expense.amount), currency: expense.currency, date: expense.date })
  const [payAmount, setPayAmount] = useState('')
  const [cashboxId, setCashboxId] = useState('')
  const idempotencyKey = useRef('')
  const remaining = Math.max(0, expense.amount - expense.paidAmount)
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Kinshasa' })
  const todayRate = exchangeRates.data?.find((rate) => rate.effectiveDate === today)?.cdfPerUsd
  const cashbox = boxes.data?.find((box) => box.id === cashboxId)
  const payValue = Number(payAmount)
  const rateRequired = Boolean(cashbox && cashbox.currency !== expense.currency)
  const amountApplied = cashbox ? convertCurrency(payValue, cashbox.currency, expense.currency, todayRate) : null
  const canPay = can('expenses.pay') && (expense.status === 'approuvee' || expense.status === 'partiellement_payee')
  const validPayment = Boolean(cashbox && cashbox.status === 'ouverte' && payValue > 0 && payValue <= cashbox.balance && amountApplied !== null && amountApplied > 0 && amountApplied <= remaining + 0.001 && (!rateRequired || todayRate))
  const canEdit = can('expenses.create') && expense.paidAmount === 0 && ['brouillon', 'en_attente', 'approuvee', 'rejetee'].includes(expense.status)
  const validEdit = Boolean(editForm.categoryId && editForm.description.trim().length >= 3 && editForm.beneficiary.trim().length >= 2 && Number(editForm.amount) > 0 && Number.isFinite(Number(editForm.amount)) && editForm.date)

  useEffect(() => {
    if (!cashbox) {
      setPayAmount('')
      return
    }
    const amount = convertCurrency(remaining, expense.currency, cashbox.currency, todayRate)
    setPayAmount(amount === null ? '' : amount.toFixed(2))
  }, [cashbox?.id, cashbox?.currency, expense.currency, remaining, todayRate])

  const act = (action: 'submit' | 'approve' | 'reject' | 'cancel') => exec(() => financeService.transitionExpense(schoolId, expense.id, action, note, actor), { success: 'Dépense mise à jour.', revalidate: ['expenses'] })
  const saveExpense = async () => {
    const result = await exec(() => financeService.updateExpense(schoolId, expense.id, { ...editForm, amount: Number(editForm.amount) }, actor), {
      success: expense.status === 'approuvee' || expense.status === 'en_attente' ? 'Modification soumise pour approbation.' : 'Dépense modifiée.',
      revalidate: ['expenses', 'cashboxes', 'metrics'],
    })
    if (result) setEditing(false)
  }
  const pay = async () => {
    idempotencyKey.current ||= createIdempotencyKey()
    const result = await exec(() => financeService.payExpense(schoolId, expense.id, payValue, cashboxId, idempotencyKey.current, actor), { success: 'Décaissement inscrit dans la caisse.', revalidate: ['expenses', 'cashboxes', 'movements', 'metrics'] })
    if (result) idempotencyKey.current = ''
  }
  const printVoucher = (paymentId: string) => exec(() => openReceiptWindow(() => financeService.downloadExpenseVoucher(schoolId, expense.id, paymentId)), { success: 'Bon de sortie ouvert.' })
  const downloadAttachment = async () => {
    const blob = await exec(() => financeService.downloadExpenseAttachment(schoolId, expense.id))
    if (!blob) return
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = expense.attachmentName ?? `${expense.reference}-justificatif`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) onClose() }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle className="flex flex-wrap items-center gap-2">{expense.reference}<Status value={expense.status} /></DialogTitle><DialogDescription>{expense.description} — {expense.beneficiary}</DialogDescription></DialogHeader>
        {editing ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-2"><Label>Rubrique</Label><Select value={editForm.categoryId} onValueChange={(value) => setEditForm({ ...editForm, categoryId: value ?? '' })}><SelectTrigger className="w-full"><SelectValue placeholder="Choisir…" /></SelectTrigger><SelectContent>{categories.data?.map((category) => <SelectItem key={category.id} value={category.id}>{category.label}</SelectItem>)}</SelectContent></Select></div>
            <div className="flex flex-col gap-2"><Label htmlFor="edit-expense-date">Date</Label><Input id="edit-expense-date" type="date" value={editForm.date} onChange={(event) => setEditForm({ ...editForm, date: event.target.value })} /></div>
            <div className="flex flex-col gap-2 sm:col-span-2"><Label htmlFor="edit-expense-description">Description</Label><Input id="edit-expense-description" maxLength={255} value={editForm.description} onChange={(event) => setEditForm({ ...editForm, description: event.target.value })} /></div>
            <div className="flex flex-col gap-2"><Label htmlFor="edit-expense-beneficiary">Bénéficiaire</Label><Input id="edit-expense-beneficiary" maxLength={180} value={editForm.beneficiary} onChange={(event) => setEditForm({ ...editForm, beneficiary: event.target.value })} /></div>
            <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-2">
              <div className="flex flex-col gap-2"><Label htmlFor="edit-expense-amount">Montant ({editForm.currency})</Label><Input id="edit-expense-amount" type="number" min="0.01" step="0.01" value={editForm.amount} onChange={(event) => setEditForm({ ...editForm, amount: event.target.value })} /></div>
              <div className="flex flex-col gap-2"><Label>Devise</Label><Select value={editForm.currency} onValueChange={(value) => setEditForm({ ...editForm, currency: (value ?? 'USD') as Currency })}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="USD">USD</SelectItem><SelectItem value="CDF">CDF</SelectItem></SelectContent></Select></div>
            </div>
            {(expense.status === 'approuvee' || expense.status === 'en_attente') && <p className="rounded-lg border border-amber-300/50 bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-200 sm:col-span-2">Cette modification repassera en attente d’approbation. Aucun paiement ne pourra être enregistré avant sa nouvelle approbation.</p>}
          </div>
        ) : <>
        {canEdit && <Button type="button" variant="outline" className="self-start" disabled={pending} onClick={() => setEditing(true)}>Modifier la dépense</Button>}
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div><dt className="text-xs text-muted-foreground">Montant</dt><dd className="font-mono">{formatMoney(expense.amount, expense.currency)}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Déjà payé</dt><dd className="font-mono">{formatMoney(expense.paidAmount, expense.currency)}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Reste à payer</dt><dd className="font-mono">{formatMoney(remaining, expense.currency)}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Rubrique</dt><dd>{expense.categoryLabel}</dd></div>
        </dl>
        {(expense.payments?.length ?? 0) > 0 && <section className="grid gap-2 rounded-lg border p-3">
          <h3 className="text-sm font-semibold">Bons de sortie</h3>
          <ul className="divide-y">
            {expense.payments?.map((payment) => <li key={payment.id} className="flex min-w-0 flex-wrap items-center justify-between gap-2 py-2">
              <div className="min-w-0 text-sm">
                <p className="font-medium">{formatMoney(payment.amountReceived, payment.currencyReceived)} sortis</p>
                <p className="break-words text-xs text-muted-foreground">{payment.cashboxName} · {formatDateTime(payment.paidAt)}{payment.currencyApplied !== payment.currencyReceived ? ` · imputé ${formatMoney(payment.amountApplied, payment.currencyApplied)}` : ''}</p>
              </div>
              <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => void printVoucher(payment.id)}><Printer />Imprimer le bon</Button>
            </li>)}
          </ul>
        </section>}
        {expense.attachmentName && <Button type="button" variant="outline" className="self-start" disabled={pending} onClick={() => void downloadAttachment()}><Download />Télécharger {expense.attachmentName}</Button>}
        <ol className="flex flex-col gap-2 border-l pl-4 text-sm">
          {expense.history.map((event, index) => <li key={`${event.at}-${index}`}><span className="font-medium">{event.action}</span> <span className="text-xs text-muted-foreground">— {event.actor}, {formatDateTime(event.at)}</span>{event.note && <p className="text-xs text-muted-foreground">{event.note}</p>}</li>)}
        </ol>
        {canPay && (
          <div className="grid gap-3 rounded-lg border p-3 sm:grid-cols-2">
            <div className="flex flex-col gap-2"><Label htmlFor="expense-pay-amount">Montant réellement décaissé ({cashbox?.currency ?? 'devise de la caisse'})</Label><Input id="expense-pay-amount" type="number" min="0.01" step="0.01" inputMode="decimal" value={payAmount} onChange={(event) => { idempotencyKey.current = ''; setPayAmount(event.target.value) }} aria-invalid={!validPayment} /></div>
            <div className="flex flex-col gap-2"><Label>Caisse</Label>
              <Select value={cashboxId} onValueChange={(value) => { idempotencyKey.current = ''; setCashboxId(value ?? '') }}><SelectTrigger className="w-full"><SelectValue placeholder="Choisir une caisse ouverte…" /></SelectTrigger>
                <SelectContent>{boxes.data?.map((box) => <SelectItem key={box.id} value={box.id} disabled={box.status !== 'ouverte'}>{box.name} — {formatMoney(box.balance, box.currency)}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            {cashbox && cashbox.currency !== expense.currency && <p className={`text-xs sm:col-span-2 ${todayRate ? 'text-muted-foreground' : 'text-destructive'}`}>{todayRate ? `Taux du jour de l’établissement : 1 USD = ${todayRate.toLocaleString('fr-CD', { minimumFractionDigits: 2, maximumFractionDigits: 6 })} CDF. Ce décaissement sera imputé à ${amountApplied === null ? '—' : formatMoney(amountApplied, expense.currency)}.` : `Aucun taux USD/CDF n’est configuré pour aujourd’hui (${today}). Enregistrez le taux de l’établissement avant ce paiement croisé.`}</p>}
            {boxes.error && <p className="text-xs text-destructive sm:col-span-2">Impossible de charger les caisses; réessayez ou vérifiez votre droit de consultation des caisses.</p>}
            {exchangeRates.error && rateRequired && <p className="text-xs text-destructive sm:col-span-2">Impossible de charger le taux de change du jour.</p>}
            <Button type="button" className="sm:col-span-2" disabled={pending || !validPayment} onClick={() => void pay()}>{pending ? 'Enregistrement…' : `Payer ${payValue > 0 && cashbox ? formatMoney(payValue, cashbox.currency) : ''}`}</Button>
          </div>
        )}
        {['brouillon', 'en_attente', 'approuvee', 'rejetee'].includes(expense.status) && (
          <div className="flex flex-col gap-2"><Label htmlFor="expense-note">Note / motif</Label><Textarea id="expense-note" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Obligatoire pour un rejet ou une annulation" /></div>
        )}
        <DialogFooter className="flex-wrap">
          {can('expenses.create') && (expense.status === 'brouillon' || expense.status === 'rejetee') && <Button type="button" variant="outline" disabled={pending} onClick={() => void act('submit')}>Soumettre</Button>}
          {can('expenses.approve') && expense.status === 'en_attente' && <><Button type="button" variant="outline" disabled={pending || !note.trim()} onClick={() => void act('reject')}>Rejeter</Button><Button type="button" disabled={pending} onClick={() => void act('approve')}>Approuver</Button></>}
          {can('expenses.approve') && ['brouillon', 'en_attente', 'approuvee', 'rejetee'].includes(expense.status) && <Button type="button" variant="ghost" disabled={pending || !note.trim()} onClick={() => void act('cancel')}>Annuler la dépense</Button>}
        </DialogFooter>
        </>}
        {editing && <DialogFooter><Button type="button" variant="outline" disabled={pending} onClick={() => setEditing(false)}>Retour</Button><Button type="button" disabled={pending || !validEdit || categories.isLoading} onClick={() => void saveExpense()}>{pending ? 'Enregistrement…' : 'Enregistrer la modification'}</Button></DialogFooter>}
      </DialogContent>
    </Dialog>
  )
}

function convertCurrency(amount: number, from: Currency, to: Currency, cdfPerUsd?: number): number | null {
  if (from === to) return roundCurrency(amount)
  if (!cdfPerUsd) return null
  return from === 'USD' ? roundCurrency(amount * cdfPerUsd) : roundCurrency(amount / cdfPerUsd)
}

function roundCurrency(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100) / 100
}
