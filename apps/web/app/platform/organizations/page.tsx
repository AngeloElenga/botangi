'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { Plus } from 'lucide-react'
import { PageHeader } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { DataTable, type Column } from '@/components/tables/data-table'
import { Status } from '@/components/common/status-badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { tenancyService, type OrganizationWithStats } from '@/features/tenancy/service'
import { useAction } from '@/lib/hooks/use-school'
import { formatDate, formatMoney, formatNumber } from '@/lib/utils/format'
import type { Organization } from '@/types/domain'

const KIND: Record<string, string> = { groupe: 'Groupe scolaire', independant: 'Établissement indépendant' }

const columns: Column<OrganizationWithStats>[] = [
  { id: 'name', header: 'Organisation', value: (r) => r.name, sortable: true, cell: (r) => <div className="flex flex-col"><span className="font-medium">{r.name}</span><span className="text-xs text-muted-foreground">{r.ownerName}</span></div> },
  { id: 'kind', header: 'Type', value: (r) => KIND[r.kind] ?? r.kind, hideOnMobile: true, cell: (r) => KIND[r.kind] ?? r.kind },
  { id: 'city', header: 'Ville', value: (r) => r.city, hideOnMobile: true, cell: (r) => r.city },
  { id: 'schools', header: 'Établ.', align: 'right', value: (r) => r.schoolCount, sortable: true, cell: (r) => <span className="font-mono">{r.schoolCount}</span> },
  { id: 'students', header: 'Élèves', align: 'right', value: (r) => r.studentCount, sortable: true, cell: (r) => <span className="font-mono">{formatNumber(r.studentCount)}</span> },
  { id: 'due', header: 'Impayés', align: 'right', value: (r) => r.outstandingInvoices, sortable: true, cell: (r) => <span className="font-mono">{formatMoney(r.outstandingInvoices)}</span> },
  { id: 'created', header: 'Création', value: (r) => r.createdAt, hideOnMobile: true, cell: (r) => formatDate(r.createdAt) },
  { id: 'status', header: 'Statut', value: (r) => r.status, cell: (r) => <Status value={r.status} /> },
]

export default function OrganizationsPage() {
  const { data, isLoading, error, mutate } = useSWR(['organizations'], () => tenancyService.organizations())
  const [open, setOpen] = useState(false)
  return (
    <RequirePermission permission="platform.organizations.manage">
      <PageHeader title="Organisations clientes" description="Chaque organisation regroupe un ou plusieurs établissements et reçoit une facturation consolidée." actions={<Button onClick={() => setOpen(true)}><Plus />Nouvelle organisation</Button>} />
      <DataTable data={data} isLoading={isLoading} error={error} onRetry={mutate} columns={columns} getRowId={(r) => r.id} exportName="organisations" />
      <CreateOrgDialog open={open} onOpenChange={setOpen} />
    </RequirePermission>
  )
}

function CreateOrgDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { exec, pending } = useAction()
  const [form, setForm] = useState({ name: '', kind: 'groupe' as Organization['kind'], ownerName: '', city: 'Kinshasa', phone: '', email: '' })
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value })
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name.trim() || !form.ownerName.trim()) return
    const ok = await exec(() => tenancyService.createOrganization(form), { success: 'Organisation créée.', revalidate: ['organizations'] })
    if (ok) onOpenChange(false)
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Nouvelle organisation</DialogTitle>
            <DialogDescription>Le propriétaire pourra ensuite créer ses établissements et désigner leurs responsables.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-2 sm:col-span-2"><Label htmlFor="o-name">Nom</Label><Input id="o-name" required value={form.name} onChange={set('name')} /></div>
            <div className="flex flex-col gap-2">
              <Label>Type</Label>
              <Select value={form.kind} onValueChange={(v) => setForm({ ...form, kind: v as Organization['kind'] })}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{Object.entries(KIND).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-2"><Label htmlFor="o-city">Ville</Label><Input id="o-city" value={form.city} onChange={set('city')} /></div>
            <div className="flex flex-col gap-2 sm:col-span-2"><Label htmlFor="o-owner">Propriétaire / promoteur</Label><Input id="o-owner" required value={form.ownerName} onChange={set('ownerName')} /></div>
            <div className="flex flex-col gap-2"><Label htmlFor="o-phone">Téléphone</Label><Input id="o-phone" value={form.phone} onChange={set('phone')} placeholder="+243 …" /></div>
            <div className="flex flex-col gap-2"><Label htmlFor="o-mail">E-mail</Label><Input id="o-mail" type="email" value={form.email} onChange={set('email')} /></div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit" disabled={pending}>Créer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
