'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { Plus } from 'lucide-react'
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

export default function ExpensesPage() {
  const { schoolId, can } = useSchool()
  const expenses = useSWR(schoolId ? ['expenses', schoolId] : null, () => financeService.expenses(schoolId))
  const categories = useSWR(schoolId ? ['expense-categories', schoolId] : null, () => financeService.expenseCategories(schoolId))
  const [creating, setCreating] = useState(false)
  const [selected, setSelected] = useState<ExpenseRow | null>(null)
  const rows = expenses.data ?? []
  const month = new Date().toISOString().slice(0, 7)
  const monthRows = rows.filter((e) => e.date.startsWith(month) && e.status !== 'annulee' && e.status !== 'rejetee')

  const columns: Column<ExpenseRow>[] = [
    { id: 'ref', header: 'Référence', value: (r) => r.reference, sortable: true, cell: (r) => <button type="button" onClick={() => setSelected(r)} className="font-mono text-xs text-primary hover:underline">{r.reference}</button> },
    { id: 'date', header: 'Date', value: (r) => r.date, sortable: true, cell: (r) => formatDate(r.date) },
    { id: 'desc', header: 'Description', value: (r) => r.description, cell: (r) => <div className="flex flex-col"><span className="font-medium">{r.description}</span><span className="text-xs text-muted-foreground">{r.categoryLabel} · {r.beneficiary}</span></div> },
    { id: 'amount', header: 'Montant', align: 'right', value: (r) => r.amount, sortable: true, cell: (r) => <span className="font-mono">{formatMoney(r.amount)}</span> },
    { id: 'paid', header: 'Payé', align: 'right', value: (r) => r.paidAmount, hideOnMobile: true, cell: (r) => <span className="font-mono text-sm">{formatMoney(r.paidAmount)}</span> },
    { id: 'status', header: 'Statut', value: (r) => r.status, cell: (r) => <Status value={r.status} /> },
  ]

  return (
    <RequirePermission permission="expenses.view">
      <PageHeader title="Dépenses" description="Brouillon → soumission → approbation → paiement. Une dépense approuvée sort de la caisse au moment du paiement."
        actions={can('expenses.create') && <Button onClick={() => setCreating(true)}><Plus />Nouvelle dépense</Button>} />
      <StatGrid>
        <StatCard label="Dépenses du mois" value={formatMoney(monthRows.reduce((s, e) => s + e.amount, 0))} />
        <StatCard label="En attente d'approbation" value={rows.filter((e) => e.status === 'en_attente').length} tone="warning" />
        <StatCard label="Approuvées non payées" value={formatMoney(rows.filter((e) => e.status === 'approuvee' || e.status === 'partiellement_payee').reduce((s, e) => s + e.amount - e.paidAmount, 0))} tone="danger" />
        <StatCard label="Payées ce mois" value={formatMoney(monthRows.reduce((s, e) => s + e.paidAmount, 0))} tone="success" />
      </StatGrid>
      {categories.data && categories.data.length > 0 && (
        <section aria-label="Budget mensuel" className="grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-2 lg:grid-cols-3">
          {categories.data.map((c) => {
            const spent = monthRows.filter((e) => e.categoryId === c.id).reduce((s, e) => s + e.amount, 0)
            const ratio = c.monthlyBudget ? (spent / c.monthlyBudget) * 100 : 0
            return (
              <div key={c.id} className="flex flex-col gap-1.5">
                <div className="flex justify-between gap-2 text-sm"><span>{c.label}</span><span className={`font-mono text-xs ${ratio > 100 ? 'text-destructive' : 'text-muted-foreground'}`}>{formatMoney(spent)} / {formatMoney(c.monthlyBudget)}</span></div>
                <Progress value={Math.min(100, ratio)} className="h-1.5" aria-label={`Budget ${c.label}`} />
              </div>
            )
          })}
        </section>
      )}
      <DataTable data={expenses.data} isLoading={expenses.isLoading} error={expenses.error} onRetry={expenses.mutate} columns={columns} getRowId={(r) => r.id} exportName="depenses" printable />
      {creating && <CreateDialog onClose={() => setCreating(false)} />}
      {selected && <ExpenseDialog expense={rows.find((e) => e.id === selected.id) ?? selected} onClose={() => setSelected(null)} />}
    </RequirePermission>
  )
}

function CreateDialog({ onClose }: { onClose: () => void }) {
  const { schoolId, actor } = useSchool()
  const categories = useSWR(['expense-categories', schoolId], () => financeService.expenseCategories(schoolId))
  const { exec, pending } = useAction()
  const [f, setF] = useState({ categoryId: '', description: '', beneficiary: '', amount: '', date: new Date().toISOString().slice(0, 10), attachmentName: '' })
  const valid = f.categoryId && f.description.trim() && f.beneficiary.trim() && Number(f.amount) > 0
  const submit = async (submitNow: boolean) => {
    const ok = await exec(() => financeService.createExpense(schoolId, { ...f, amount: Number(f.amount), attachmentName: f.attachmentName || undefined }, submitNow, actor), { success: submitNow ? 'Dépense soumise.' : 'Brouillon enregistré.', revalidate: ['expenses'] })
    if (ok) onClose()
  }
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) onClose() }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Nouvelle dépense</DialogTitle><DialogDescription>Joignez la pièce justificative (facture, bon) si disponible.</DialogDescription></DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2"><Label>Catégorie</Label>
            <Select value={f.categoryId} onValueChange={(v) => setF({ ...f, categoryId: v })}><SelectTrigger className="w-full"><SelectValue placeholder="Choisir…" /></SelectTrigger><SelectContent>{categories.data?.map((c) => <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>)}</SelectContent></Select>
          </div>
          <div className="flex flex-col gap-2"><Label htmlFor="ex-date">Date</Label><Input id="ex-date" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></div>
          <div className="flex flex-col gap-2 sm:col-span-2"><Label htmlFor="ex-desc">Description</Label><Input id="ex-desc" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
          <div className="flex flex-col gap-2"><Label htmlFor="ex-ben">Bénéficiaire</Label><Input id="ex-ben" value={f.beneficiary} onChange={(e) => setF({ ...f, beneficiary: e.target.value })} /></div>
          <div className="flex flex-col gap-2"><Label htmlFor="ex-amount">Montant (USD)</Label><Input id="ex-amount" inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></div>
          <div className="flex flex-col gap-2 sm:col-span-2"><Label htmlFor="ex-file">Pièce justificative</Label><Input id="ex-file" type="file" accept="image/*,.pdf" onChange={(e) => setF({ ...f, attachmentName: e.target.files?.[0]?.name ?? '' })} /></div>
        </div>
        <DialogFooter><Button variant="outline" disabled={!valid || pending} onClick={() => submit(false)}>Brouillon</Button><Button disabled={!valid || pending} onClick={() => submit(true)}>Soumettre</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ExpenseDialog({ expense: e, onClose }: { expense: ExpenseRow; onClose: () => void }) {
  const { schoolId, actor, can } = useSchool()
  const boxes = useSWR(['cashboxes', schoolId], () => financeService.cashboxes(schoolId))
  const { exec, pending } = useAction()
  const [note, setNote] = useState('')
  const [payAmount, setPayAmount] = useState(String(e.amount - e.paidAmount))
  const [cashboxId, setCashboxId] = useState('')
  const remaining = e.amount - e.paidAmount
  const act = (a: 'submit' | 'approve' | 'reject' | 'cancel') => exec(() => financeService.transitionExpense(schoolId, e.id, a, note, actor), { success: 'Dépense mise à jour.', revalidate: ['expenses'] })
  const pay = () => exec(() => financeService.payExpense(schoolId, e.id, Number(payAmount), cashboxId, actor), { success: 'Paiement enregistré.', revalidate: ['expenses', 'cashboxes', 'movements', 'metrics'] })
  const canPay = can('expenses.pay') && (e.status === 'approuvee' || e.status === 'partiellement_payee')
  const payValue = Number(payAmount)

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) onClose() }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle className="flex flex-wrap items-center gap-2">{e.reference}<Status value={e.status} /></DialogTitle><DialogDescription>{e.description} — {e.beneficiary}</DialogDescription></DialogHeader>
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div><dt className="text-xs text-muted-foreground">Montant</dt><dd className="font-mono">{formatMoney(e.amount)}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Reste à payer</dt><dd className="font-mono">{formatMoney(remaining)}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Catégorie</dt><dd>{e.categoryLabel}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Pièce</dt><dd className="font-mono text-xs">{e.attachmentName ?? '—'}</dd></div>
        </dl>
        <ol className="flex flex-col gap-2 border-l pl-4 text-sm">
          {e.history.map((h, i) => <li key={i}><span className="font-medium">{h.action}</span> <span className="text-xs text-muted-foreground">— {h.actor}, {formatDateTime(h.at)}</span>{h.note && <p className="text-xs text-muted-foreground">{h.note}</p>}</li>)}
        </ol>
        {canPay && (
          <div className="grid gap-3 rounded-lg border p-3 sm:grid-cols-2">
            <div className="flex flex-col gap-2"><Label htmlFor="ex-pay">Montant à payer</Label><Input id="ex-pay" inputMode="decimal" value={payAmount} onChange={(ev) => setPayAmount(ev.target.value)} aria-invalid={!(payValue > 0 && payValue <= remaining)} /></div>
            <div className="flex flex-col gap-2"><Label>Caisse</Label>
              <Select value={cashboxId} onValueChange={(v) => setCashboxId(v ?? "")}><SelectTrigger className="w-full"><SelectValue placeholder="Choisir…" /></SelectTrigger>
                <SelectContent>{boxes.data?.map((b) => <SelectItem key={b.id} value={b.id} disabled={b.status !== 'ouverte' || b.balance < payValue}>{b.name} — {formatMoney(b.balance)}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <Button className="sm:col-span-2" disabled={pending || !cashboxId || !(payValue > 0 && payValue <= remaining)} onClick={pay}>Payer {payValue > 0 ? formatMoney(payValue) : ''}</Button>
          </div>
        )}
        {['brouillon', 'en_attente', 'approuvee', 'rejetee'].includes(e.status) && (
          <div className="flex flex-col gap-2"><Label htmlFor="ex-note">Note / motif</Label><Textarea id="ex-note" value={note} onChange={(ev) => setNote(ev.target.value)} placeholder="Obligatoire pour un rejet ou une annulation" /></div>
        )}
        <DialogFooter className="flex-wrap">
          {can('expenses.create') && (e.status === 'brouillon' || e.status === 'rejetee') && <Button variant="outline" disabled={pending} onClick={() => act('submit')}>Soumettre</Button>}
          {can('expenses.approve') && e.status === 'en_attente' && <><Button variant="outline" disabled={pending || !note.trim()} onClick={() => act('reject')}>Rejeter</Button><Button disabled={pending} onClick={() => act('approve')}>Approuver</Button></>}
          {can('expenses.approve') && ['brouillon', 'en_attente', 'approuvee', 'rejetee'].includes(e.status) && <Button variant="ghost" disabled={pending || !note.trim()} onClick={() => act('cancel')}>Annuler la dépense</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
