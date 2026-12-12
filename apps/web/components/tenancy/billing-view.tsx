'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { Plus } from 'lucide-react'
import { Section } from '@/components/layout/page-header'
import { StatCard, StatGrid } from '@/components/common/stat-card'
import { DataTable, type Column } from '@/components/tables/data-table'
import { Status } from '@/components/common/status-badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { tenancyService } from '@/features/tenancy/service'
import { useAction } from '@/lib/hooks/use-school'
import { formatDate, formatMoney } from '@/lib/utils/format'
import type { PlatformInvoice, PlatformPayment } from '@/types/domain'

type InvoiceRow = PlatformInvoice & { schoolName: string; organizationName: string }
type PaymentRow = PlatformPayment & { organizationName: string }

const METHOD: Record<string, string> = { virement: 'Virement bancaire', mobile_money: 'Mobile Money', especes: 'Espèces' }

/** BOTANGI subscription billing — distinct from school fees */
export function BillingView({ organizationId, canRecord }: { organizationId?: string; canRecord: boolean }) {
  const invoices = useSWR(['invoices', organizationId ?? 'all'], () => tenancyService.invoices(organizationId))
  const payments = useSWR(['platform-payments', organizationId ?? 'all'], () => tenancyService.platformPayments(organizationId))
  const [open, setOpen] = useState(false)

  const list = invoices.data ?? []
  const total = list.reduce((s, i) => s + i.amount, 0)
  const paid = list.reduce((s, i) => s + i.paidAmount, 0)
  const late = list.filter((i) => i.status === 'en_retard')

  const invCols: Column<InvoiceRow>[] = [
    { id: 'no', header: 'Facture', value: (r) => r.number, sortable: true, cell: (r) => <span className="font-mono text-xs">{r.number}</span> },
    ...(organizationId ? [] : [{ id: 'org', header: 'Organisation', value: (r: InvoiceRow) => r.organizationName, cell: (r: InvoiceRow) => r.organizationName }]),
    { id: 'school', header: 'Établissement', value: (r) => r.schoolName, cell: (r) => r.schoolName },
    { id: 'period', header: 'Période', value: (r) => r.periodLabel, hideOnMobile: true, cell: (r) => r.periodLabel },
    { id: 'amount', header: 'Montant', align: 'right', value: (r) => r.amount, sortable: true, cell: (r) => <span className="font-mono">{formatMoney(r.amount)}</span> },
    { id: 'paid', header: 'Réglé', align: 'right', value: (r) => r.paidAmount, hideOnMobile: true, cell: (r) => <span className="font-mono">{formatMoney(r.paidAmount)}</span> },
    { id: 'due', header: 'Échéance', value: (r) => r.dueDate, sortable: true, cell: (r) => formatDate(r.dueDate) },
    { id: 'status', header: 'Statut', value: (r) => r.status, cell: (r) => <Status value={r.status} /> },
  ]

  const payCols: Column<PaymentRow>[] = [
    { id: 'date', header: 'Date', value: (r) => r.date, sortable: true, cell: (r) => formatDate(r.date) },
    ...(organizationId ? [] : [{ id: 'org', header: 'Organisation', value: (r: PaymentRow) => r.organizationName, cell: (r: PaymentRow) => r.organizationName }]),
    { id: 'amount', header: 'Montant', align: 'right', value: (r) => r.amount, cell: (r) => <span className="font-mono">{formatMoney(r.amount)}</span> },
    { id: 'method', header: 'Moyen', value: (r) => METHOD[r.method], cell: (r) => METHOD[r.method] },
    { id: 'ref', header: 'Référence', value: (r) => r.reference, hideOnMobile: true, cell: (r) => <span className="font-mono text-xs">{r.reference}</span> },
    { id: 'alloc', header: 'Factures réglées', value: (r) => r.allocations.length, cell: (r) => `${r.allocations.length} facture(s)` },
  ]

  return (
    <>
      <StatGrid>
        <StatCard label="Total facturé" value={formatMoney(total)} />
        <StatCard label="Réglé" value={formatMoney(paid)} tone="success" />
        <StatCard label="Reste dû" value={formatMoney(total - paid)} tone="warning" />
        <StatCard label="Factures en retard" value={late.length} tone="danger" hint={formatMoney(late.reduce((s, i) => s + i.amount - i.paidAmount, 0))} />
      </StatGrid>
      <Section title="Factures d'abonnement" description="Une facture par établissement et par période.">
        <DataTable data={invoices.data} isLoading={invoices.isLoading} error={invoices.error} columns={invCols} getRowId={(r) => r.id} exportName="factures-botangi" printable />
      </Section>
      <Section title="Paiements reçus" description="Un paiement global peut régler plusieurs factures (imputation sur les plus anciennes)." actions={canRecord && <Button size="sm" onClick={() => setOpen(true)}><Plus />Enregistrer un paiement</Button>}>
        <DataTable data={payments.data} isLoading={payments.isLoading} columns={payCols} getRowId={(r) => r.id} exportName="paiements-botangi" />
      </Section>
      {canRecord && <RecordPaymentDialog open={open} onOpenChange={setOpen} organizationId={organizationId} />}
    </>
  )
}

function RecordPaymentDialog({ open, onOpenChange, organizationId }: { open: boolean; onOpenChange: (v: boolean) => void; organizationId?: string }) {
  const orgs = useSWR(organizationId ? null : ['organizations'], () => tenancyService.organizations())
  const { exec, pending } = useAction()
  const [org, setOrg] = useState(organizationId ?? '')
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<PlatformPayment['method']>('virement')
  const [reference, setReference] = useState('')
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const ok = await exec(() => tenancyService.recordPlatformPayment({ organizationId: org, amount: Number(amount), method, reference }), { success: 'Paiement enregistré et imputé.', revalidate: ['invoices', 'platform-payments', 'organizations'] })
    if (ok) { setAmount(''); setReference(''); onOpenChange(false) }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Paiement d&apos;abonnement</DialogTitle>
            <DialogDescription>Le montant est imputé automatiquement aux factures ouvertes, de la plus ancienne à la plus récente.</DialogDescription>
          </DialogHeader>
          {!organizationId && (
            <div className="flex flex-col gap-2">
              <Label>Organisation</Label>
              <Select value={org} onValueChange={setOrg}>
                <SelectTrigger className="w-full"><SelectValue placeholder="Choisir…" /></SelectTrigger>
                <SelectContent>{orgs.data?.map((o) => <SelectItem key={o.id} value={o.id}>{o.outstandingInvoices === undefined ? o.name : o.name + ' — ' + formatMoney(o.outstandingInvoices) + ' dû'}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-2"><Label htmlFor="pp-amount">Montant (USD)</Label><Input id="pp-amount" type="number" min="0" step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
            <div className="flex flex-col gap-2">
              <Label>Moyen</Label>
              <Select value={method} onValueChange={(v) => setMethod(v as PlatformPayment['method'])}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{Object.entries(METHOD).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div className="flex flex-col gap-2"><Label htmlFor="pp-ref">Référence</Label><Input id="pp-ref" required value={reference} onChange={(e) => setReference(e.target.value)} /></div>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit" disabled={pending || !org}>Enregistrer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
