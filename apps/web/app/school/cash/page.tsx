'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { ArrowDownLeft, ArrowUpRight, Lock, Unlock } from 'lucide-react'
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
import type { CashMovement } from '@/types/domain'

const CHANNEL = { especes: 'Espèces', banque: 'Banque', mobile_money: 'Mobile Money' } as const

export default function CashPage() {
  const { schoolId, actor, can } = useSchool()
  const boxes = useSWR(schoolId ? ['cashboxes', schoolId] : null, () => financeService.cashboxes(schoolId))
  const [filter, setFilter] = useState('all')
  const movements = useSWR(schoolId ? ['movements', schoolId, filter] : null, () => financeService.movements(schoolId, filter === 'all' ? undefined : filter))
  const [closing, setClosing] = useState<CashboxRow | null>(null)
  const { exec, pending } = useAction()
  const boxName = (id: string) => boxes.data?.find((b) => b.id === id)?.name ?? ''

  const columns: Column<CashMovement>[] = [
    { id: 'date', header: 'Date', value: (r) => r.date, sortable: true, cell: (r) => <span className="text-sm">{formatDateTime(r.date)}</span> },
    { id: 'label', header: 'Libellé', value: (r) => r.label, cell: (r) => <div className="flex items-center gap-2">{r.direction === 'entree' ? <ArrowDownLeft className="size-4 shrink-0 text-success" aria-label="Entrée" /> : <ArrowUpRight className="size-4 shrink-0 text-destructive" aria-label="Sortie" />}<div className="flex flex-col"><span>{r.label}</span><span className="text-xs text-muted-foreground">{boxName(r.cashboxId)} · {r.actor}</span></div></div> },
    { id: 'amount', header: 'Montant', align: 'right', value: (r) => (r.direction === 'entree' ? r.amount : -r.amount), sortable: true, cell: (r) => <span className={`font-mono ${r.direction === 'entree' ? 'text-success' : 'text-destructive'}`}>{r.direction === 'entree' ? '+' : '−'}{formatMoney(r.amount)}</span> },
    { id: 'status', header: 'Statut', value: (r) => r.status, hideOnMobile: true, cell: (r) => <Status value={r.status} /> },
  ]

  return (
    <RequirePermission permission="cash.view">
      <PageHeader title="Caisse" description="Soldes en temps réel par caisse. La clôture compare le montant compté au solde théorique et trace tout écart." />
      {boxes.error ? <ErrorState error={boxes.error} onRetry={boxes.mutate} /> : !boxes.data ? <LoadingBlock /> : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {boxes.data.map((b) => (
            <article key={b.id} className="flex flex-col gap-3 rounded-lg border bg-card p-5">
              <div className="flex items-start justify-between gap-2"><div className="flex flex-col"><h2 className="font-medium">{b.name}</h2><span className="text-xs text-muted-foreground">{CHANNEL[b.channel]}</span></div><Status value={b.status} /></div>
              <p className="font-mono text-3xl font-semibold tracking-tight">{formatMoney(b.balance)}</p>
              <div className="flex gap-4 font-mono text-xs"><span className="text-success">+{formatMoney(b.todayIn)} aujourd&apos;hui</span><span className="text-destructive">−{formatMoney(b.todayOut)}</span></div>
              {can('cash.manage') && (b.status === 'ouverte'
                ? <Button variant="outline" size="sm" onClick={() => setClosing(b)}><Lock />Clôturer</Button>
                : <Button size="sm" disabled={pending} onClick={() => exec(() => financeService.openCashbox(schoolId, b.id, actor), { success: 'Caisse ouverte.', revalidate: ['cashboxes', 'movements'] })}><Unlock />Ouvrir</Button>)}
            </article>
          ))}
        </div>
      )}
      <DataTable data={movements.data} isLoading={movements.isLoading} error={movements.error} columns={columns} getRowId={(r) => r.id} exportName="mouvements-caisse" printable
        toolbar={<Select value={filter} onValueChange={(v) => setFilter(v ?? "")}><SelectTrigger size="sm" className="w-44" aria-label="Caisse"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Toutes les caisses</SelectItem>{boxes.data?.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}</SelectContent></Select>} />
      {closing && <CloseDialog box={closing} onClose={() => setClosing(null)} />}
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
    const ok = await exec(() => financeService.closeCashbox(schoolId, box.id, Number(counted), note, actor), { success: 'Caisse clôturée.', revalidate: ['cashboxes', 'movements', 'metrics'] })
    if (ok !== undefined) onClose()
  }
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) onClose() }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Clôturer {box.name}</DialogTitle><DialogDescription>Solde théorique : {formatMoney(box.balance)}</DialogDescription></DialogHeader>
        <div className="flex flex-col gap-2"><Label htmlFor="cl-count">Montant compté</Label><Input id="cl-count" inputMode="decimal" value={counted} onChange={(e) => setCounted(e.target.value)} className="font-mono" /></div>
        {needsNote && <p className={`text-sm font-medium ${diff < 0 ? 'text-destructive' : 'text-warning-foreground'}`}>Écart de {diff > 0 ? '+' : ''}{formatMoney(diff)}</p>}
        <div className="flex flex-col gap-2"><Label htmlFor="cl-note">Observation{needsNote ? ' (obligatoire en cas d’écart)' : ''}</Label><Textarea id="cl-note" value={note} onChange={(e) => setNote(e.target.value)} /></div>
        <DialogFooter><Button variant="outline" disabled={pending} onClick={onClose}>Annuler</Button><Button disabled={pending || Number.isNaN(Number(counted)) || (needsNote && !note.trim())} onClick={submit}>Clôturer</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
