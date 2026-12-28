'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import useSWR from 'swr'
import { ArrowDownLeft, ArrowUpRight, Lock, Plus, Unlock } from 'lucide-react'
import { PageHeader } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { Status } from '@/components/common/status-badge'
import { ErrorState, LoadingBlock } from '@/components/common/states'
import { DataTable, type Column } from '@/components/tables/data-table'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { financeService, type CashboxRow } from '@/features/finance/service'
import { useAction, useSchool } from '@/lib/hooks/use-school'
import { formatDateTime, formatMoney } from '@/lib/utils/format'
import type { CashClosure, CashMovement } from '@/types/domain'
import type { Currency, PaymentChannel } from '@/types/domain'

const CHANNEL = { especes: 'Espèces', banque: 'Banque', mobile_money: 'Mobile Money' } as const

export default function CashPage() {
  const { schoolId, actor, can } = useSchool()
  const router = useRouter()
  const boxes = useSWR(schoolId ? ['cashboxes', schoolId] : null, () => financeService.cashboxes(schoolId))
  const [filter, setFilter] = useState('all')
  const movements = useSWR(schoolId ? ['movements', schoolId, filter] : null, () => financeService.movements(schoolId, filter === 'all' ? undefined : filter))
  const closures = useSWR(schoolId ? ['cash-closures', schoolId, filter] : null, () => financeService.cashClosures(schoolId, filter === 'all' ? undefined : filter))
  const [closing, setClosing] = useState<CashboxRow | null>(null)
  const [creating, setCreating] = useState(false)
  const { exec, pending } = useAction()
  const boxName = (id: string) => boxes.data?.find((b) => b.id === id)?.name ?? ''

  const columns: Column<CashMovement>[] = [
    { id: 'date', header: 'Date', value: (r) => r.date, sortable: true, cell: (r) => <span className="text-sm">{formatDateTime(r.date)}</span> },
    { id: 'label', header: 'Libellé', value: (r) => r.label, cell: (r) => <div className="flex items-center gap-2">{r.direction === 'entree' ? <ArrowDownLeft className="size-4 shrink-0 text-success" aria-label="Entrée" /> : <ArrowUpRight className="size-4 shrink-0 text-destructive" aria-label="Sortie" />}<div className="flex flex-col"><span>{r.label}</span><span className="text-xs text-muted-foreground">{boxName(r.cashboxId)} · {r.actor}</span></div></div> },
    { id: 'amount', header: 'Montant', align: 'right', value: (r) => (r.direction === 'entree' ? r.amount : -r.amount), sortable: true, cell: (r) => <span className={`font-mono ${r.direction === 'entree' ? 'text-success' : 'text-destructive'}`}>{r.direction === 'entree' ? '+' : '−'}{formatMoney(r.amount, r.currency ?? 'USD')}</span> },
    { id: 'status', header: 'Statut', value: (r) => r.status, hideOnMobile: true, cell: (r) => <Status value={r.status} /> },
  ]

  const closureColumns: Column<CashClosure>[] = [
    { id: 'date', header: 'Clôture', value: (row) => row.closedAt, sortable: true, cell: (row) => <span className="text-sm">{formatDateTime(row.closedAt)}</span> },
    { id: 'box', header: 'Caisse', value: (row) => row.cashboxName, cell: (row) => row.cashboxName },
    { id: 'opening', header: 'Ouverture', align: 'right', value: (row) => row.openingBalance, cell: (row) => formatMoney(row.openingBalance, row.currency) },
    { id: 'in', header: 'Entrées', align: 'right', value: (row) => row.totalIn, cell: (row) => <span className="text-success">+{formatMoney(row.totalIn, row.currency)}</span> },
    { id: 'out', header: 'Sorties', align: 'right', value: (row) => row.totalOut, cell: (row) => <span className="text-destructive">−{formatMoney(row.totalOut, row.currency)}</span> },
    { id: 'expected', header: 'Théorique', align: 'right', value: (row) => row.theoreticalBalance, cell: (row) => formatMoney(row.theoreticalBalance, row.currency) },
    { id: 'counted', header: 'Compté', align: 'right', value: (row) => row.countedBalance, cell: (row) => formatMoney(row.countedBalance, row.currency) },
    { id: 'difference', header: 'Écart', align: 'right', value: (row) => row.difference, cell: (row) => <span className={row.difference === 0 ? 'text-success' : 'text-destructive'}>{row.difference > 0 ? '+' : ''}{formatMoney(row.difference, row.currency)}</span> },
  ]

  return (
    <RequirePermission permission="cash.view">
      <PageHeader title="Caisse" description="Soldes en temps réel par caisse. La clôture compare le montant compté au solde théorique et trace tout écart."
        actions={(
          <div className="flex flex-wrap gap-2">
            {can('expenses.view') && <Button variant="outline" onClick={() => router.push('/school/expenses')}><ArrowUpRight />Dépenses et sorties</Button>}
            {can('cash.manage') && <Button onClick={() => setCreating(true)}><Plus />Nouvelle caisse</Button>}
          </div>
        )} />
      <p className="mb-4 rounded-lg border bg-muted/30 px-3 py-2 text-sm text-muted-foreground">Une sortie de caisse est créée quand une dépense approuvée est payée. Les paiements des frais scolaires alimentent les entrées. Les deux restent visibles séparément dans le journal ci-dessous.</p>
      {boxes.error ? <ErrorState error={boxes.error} onRetry={boxes.mutate} /> : !boxes.data ? <LoadingBlock /> : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {boxes.data.map((b) => (
            <article key={b.id} className="flex flex-col gap-3 rounded-lg border bg-card p-5">
              <div className="flex items-start justify-between gap-2"><div className="flex flex-col"><h2 className="font-medium">{b.name}</h2><span className="text-xs text-muted-foreground">{CHANNEL[b.channel]}</span></div><Status value={b.status} /></div>
              <p className="font-mono text-3xl font-semibold tracking-tight">{formatMoney(b.balance, b.currency)}</p>
              <p className="text-xs text-muted-foreground">Ouverture du jour : {formatMoney(b.todayOpeningBalance, b.currency)} · Théorique : {formatMoney(b.todayTheoreticalBalance, b.currency)}</p>
              <div className="flex gap-4 font-mono text-xs"><span className="text-success">+{formatMoney(b.todayIn, b.currency)} aujourd&apos;hui</span><span className="text-destructive">−{formatMoney(b.todayOut, b.currency)}</span></div>
              {can('cash.manage') && (b.status === 'ouverte'
                ? <Button variant="outline" size="sm" onClick={() => setClosing(b)}><Lock />Clôturer</Button>
                : <Button size="sm" disabled={pending} onClick={() => exec(() => financeService.openCashbox(schoolId, b.id, actor), { success: 'Caisse ouverte.', revalidate: ['cashboxes', 'movements'] })}><Unlock />Ouvrir</Button>)}
            </article>
          ))}
        </div>
      )}
      {!boxes.isLoading && !boxes.error && boxes.data?.length === 0 && <p className="mt-4 rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">Aucune caisse n’est encore configurée pour cet établissement.</p>}
      <DataTable data={movements.data} isLoading={movements.isLoading} error={movements.error} columns={columns} getRowId={(r) => r.id} exportName="mouvements-caisse" printable
        toolbar={<Select value={filter} onValueChange={(v) => setFilter(v ?? "")}><SelectTrigger size="sm" className="w-44" aria-label="Caisse"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Toutes les caisses</SelectItem>{boxes.data?.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}</SelectContent></Select>} />
      <section className="mt-6 flex flex-col gap-3">
        <div><h2 className="text-lg font-semibold">Historique des clôtures</h2><p className="text-sm text-muted-foreground">Chaque clôture conserve l’ouverture, les entrées, les sorties, le montant attendu, le montant compté et l’écart.</p></div>
        <DataTable data={closures.data} isLoading={closures.isLoading} error={closures.error} onRetry={closures.mutate} columns={closureColumns} getRowId={(row) => row.id} exportName="clotures-caisse" printable />
      </section>
      {closing && <CloseDialog box={closing} onClose={() => setClosing(null)} />}
      {creating && <CreateCashboxDialog onClose={() => setCreating(false)} />}
    </RequirePermission>
  )
}

function CloseDialog({ box, onClose }: { box: CashboxRow; onClose: () => void }) {
  const { schoolId, actor } = useSchool()
  const { exec, pending } = useAction()
  const [counted, setCounted] = useState(String(box.balance))
  const [note, setNote] = useState('')
  const diff = Number(counted) - box.balance
  const needsNote = Math.abs(diff) > 0.009
  const submit = async () => {
    const ok = await exec(() => financeService.closeCashbox(schoolId, box.id, Number(counted), note, actor), { success: 'Caisse clôturée.', revalidate: ['cashboxes', 'movements', 'cash-closures', 'metrics'] })
    if (ok !== undefined) onClose()
  }
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) onClose() }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Clôturer {box.name}</DialogTitle><DialogDescription>Solde théorique : {formatMoney(box.balance, box.currency)}</DialogDescription></DialogHeader>
        <div className="flex flex-col gap-2"><Label htmlFor="cl-count">Montant compté</Label><Input id="cl-count" inputMode="decimal" value={counted} onChange={(e) => setCounted(e.target.value)} className="font-mono" /></div>
        {needsNote && <p className={`text-sm font-medium ${diff < 0 ? 'text-destructive' : 'text-warning-foreground'}`}>Écart de {diff > 0 ? '+' : ''}{formatMoney(diff, box.currency)}</p>}
        <div className="flex flex-col gap-2"><Label htmlFor="cl-note">Observation{needsNote ? ' (obligatoire en cas d’écart)' : ''}</Label><Textarea id="cl-note" value={note} onChange={(e) => setNote(e.target.value)} /></div>
        <DialogFooter><Button variant="outline" disabled={pending} onClick={onClose}>Annuler</Button><Button disabled={pending || Number.isNaN(Number(counted)) || (needsNote && !note.trim())} onClick={submit}>Clôturer</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function CreateCashboxDialog({ onClose }: { onClose: () => void }) {
  const { schoolId, actor } = useSchool()
  const { exec, pending } = useAction()
  const [name, setName] = useState('')
  const [channel, setChannel] = useState<PaymentChannel>('especes')
  const [currency, setCurrency] = useState<Currency>('USD')
  const [openingBalance, setOpeningBalance] = useState('0')
  const valid = name.trim().length > 0 && Number(openingBalance) >= 0 && openingBalance.trim() !== ''

  const submit = async () => {
    const created = await exec(() => financeService.createCashbox(schoolId, {
      name: name.trim(),
      channel,
      currency,
      openingBalance: Number(openingBalance),
    }, actor), { success: 'Caisse créée. Ouvrez-la avant le premier encaissement.', revalidate: ['cashboxes', 'movements'] })
    if (created) onClose()
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) onClose() }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Créer une caisse</DialogTitle><DialogDescription>Une caisse garde une seule devise et un seul canal de paiement. Elle sera créée fermée; ouvrez-la pour autoriser les encaissements.</DialogDescription></DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2 sm:col-span-2"><Label htmlFor="cashbox-name">Nom de la caisse</Label><Input id="cashbox-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Ex. Caisse principale" /></div>
          <div className="flex flex-col gap-2"><Label>Canal</Label><Select value={channel} onValueChange={(value) => setChannel((value ?? 'especes') as PaymentChannel)}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="especes">Espèces</SelectItem><SelectItem value="banque">Banque</SelectItem><SelectItem value="mobile_money">Mobile Money</SelectItem></SelectContent></Select></div>
          <div className="flex flex-col gap-2"><Label>Devise</Label><Select value={currency} onValueChange={(value) => setCurrency((value ?? 'USD') as Currency)}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="USD">USD</SelectItem><SelectItem value="CDF">CDF</SelectItem></SelectContent></Select></div>
          <div className="flex flex-col gap-2 sm:col-span-2"><Label htmlFor="cashbox-opening">Solde de départ ({currency})</Label><Input id="cashbox-opening" inputMode="decimal" value={openingBalance} onChange={(event) => setOpeningBalance(event.target.value)} /></div>
        </div>
        <DialogFooter><Button variant="outline" disabled={pending} onClick={onClose}>Annuler</Button><Button disabled={!valid || pending} onClick={submit}>{pending ? 'Création…' : 'Créer la caisse'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
