'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { MoreHorizontal, Plus } from 'lucide-react'
import { DataTable, type Column } from '@/components/tables/data-table'
import { Status } from '@/components/common/status-badge'
import { ConfirmDialog } from '@/components/common/confirm-dialog'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Progress } from '@/components/ui/progress'
import { tenancyService, type SchoolWithMetrics } from '@/features/tenancy/service'
import { useAction } from '@/lib/hooks/use-school'
import { formatMoney, formatNumber, formatPercent } from '@/lib/utils/format'
import type { School } from '@/types/domain'

const KIND: Record<string, string> = { maternelle: 'Maternelle', primaire: 'Primaire', secondaire: 'Secondaire', complexe: 'Complexe scolaire', itm: 'Institut technique' }

/** Shared by the platform (all organizations) and organization (own schools) spaces */
export function SchoolsTable({ organizationId, canManage, canSuspend }: { organizationId?: string; canManage: boolean; canSuspend: boolean }) {
  const { data, isLoading, error, mutate } = useSWR(['schools', organizationId ?? 'all'], () => tenancyService.schoolsWithMetrics(organizationId))
  const [creating, setCreating] = useState(false)
  const [suspending, setSuspending] = useState<SchoolWithMetrics | null>(null)
  const { exec, pending } = useAction()

  const columns: Column<SchoolWithMetrics>[] = [
    { id: 'name', header: 'Établissement', value: (r) => r.name, sortable: true, cell: (r) => <div className="flex flex-col"><span className="font-medium">{r.name}</span><span className="font-mono text-xs text-muted-foreground">{r.code} · {KIND[r.kind] ?? r.kind}</span></div> },
    ...(organizationId ? [] : [{ id: 'org', header: 'Organisation', value: (r: SchoolWithMetrics) => r.organizationName, hideOnMobile: true, cell: (r: SchoolWithMetrics) => r.organizationName }]),
    { id: 'loc', header: 'Localisation', value: (r) => `${r.commune}, ${r.city}`, hideOnMobile: true, cell: (r) => `${r.commune}, ${r.city}` },
    { id: 'students', header: 'Élèves', align: 'right', value: (r) => r.metrics.students, sortable: true, cell: (r) => <span className="font-mono">{formatNumber(r.metrics.students)}</span> },
    { id: 'att', header: 'Présence du jour', align: 'right', value: (r) => r.metrics.attendanceRate, sortable: true, hideOnMobile: true, cell: (r) => <span className="font-mono">{formatPercent(r.metrics.attendanceRate)}</span> },
    {
      id: 'coll', header: 'Recouvrement', value: (r) => r.metrics.collectionRate, sortable: true,
      cell: (r) => (
        <div className="flex min-w-28 flex-col gap-1">
          <span className="font-mono text-xs">{formatPercent(r.metrics.collectionRate, 0)} · {formatMoney(r.metrics.collected)}</span>
          <Progress value={r.metrics.collectionRate} className="h-1.5" aria-label="Taux de recouvrement" />
        </div>
      ),
    },
    { id: 'director', header: 'Directeur', value: (r) => r.directorName, hideOnMobile: true, cell: (r) => r.directorName },
    { id: 'status', header: 'Statut', value: (r) => r.status, cell: (r) => <Status value={r.status} /> },
    ...(canSuspend
      ? [{
          id: 'actions', header: '', cell: (r: SchoolWithMetrics) => (
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label="Actions" />}><MoreHorizontal /></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {r.status === 'active' ? (
                  <DropdownMenuItem variant="destructive" onSelect={() => setSuspending(r)}>Suspendre</DropdownMenuItem>
                ) : (
                  <DropdownMenuItem disabled={pending} onSelect={() => exec(() => tenancyService.setSchoolStatus(r.id, 'active'), { success: 'Établissement réactivé.', revalidate: ['schools'] })}>Réactiver</DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          ),
        }]
      : []),
  ]

  return (
    <>
      <DataTable
        data={data}
        isLoading={isLoading}
        error={error}
        onRetry={mutate}
        columns={columns}
        getRowId={(r) => r.id}
        exportName="etablissements"
        toolbar={canManage && <Button size="sm" onClick={() => setCreating(true)}><Plus />Nouvel établissement</Button>}
      />
      {canManage && <CreateSchoolDialog open={creating} onOpenChange={setCreating} organizationId={organizationId} />}
      <ConfirmDialog
        open={!!suspending}
        onOpenChange={(v) => !v && setSuspending(null)}
        title={`Suspendre ${suspending?.name ?? ''} ?`}
        description="Les utilisateurs de l'établissement perdront l'accès jusqu'à réactivation. Les données sont conservées."
        destructive
        confirmLabel="Suspendre"
        onConfirm={async () => {
          if (suspending) await exec(() => tenancyService.setSchoolStatus(suspending.id, 'suspendue'), { success: 'Établissement suspendu.', revalidate: ['schools'] })
          setSuspending(null)
        }}
      />
    </>
  )
}

function CreateSchoolDialog({ open, onOpenChange, organizationId }: { open: boolean; onOpenChange: (v: boolean) => void; organizationId?: string }) {
  const orgs = useSWR(organizationId ? null : ['organizations'], () => tenancyService.organizations())
  const { exec, pending } = useAction()
  const empty = { organizationId: organizationId ?? '', name: '', shortName: '', code: '', kind: 'complexe' as School['kind'], city: 'Kinshasa', commune: '', address: '', phone: '', directorName: '' }
  const [form, setForm] = useState(empty)
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value })
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.organizationId || !form.name || !form.code) return
    const ok = await exec(() => tenancyService.createSchool({ ...form, shortName: form.shortName || form.name }), { success: 'Établissement créé (abonnement en essai).', revalidate: ['schools', 'organizations'] })
    if (ok) { setForm(empty); onOpenChange(false) }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Nouvel établissement</DialogTitle>
            <DialogDescription>Chaque établissement dispose de ses propres données, abonnement et responsables.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            {!organizationId && (
              <div className="flex flex-col gap-2 sm:col-span-2">
                <Label>Organisation</Label>
                <Select value={form.organizationId} onValueChange={(v) => setForm({ ...form, organizationId: v })}>
                  <SelectTrigger className="w-full"><SelectValue placeholder="Choisir…" /></SelectTrigger>
                  <SelectContent>{orgs.data?.map((o) => <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            )}
            <div className="flex flex-col gap-2 sm:col-span-2"><Label htmlFor="s-name">Nom complet</Label><Input id="s-name" required value={form.name} onChange={set('name')} /></div>
            <div className="flex flex-col gap-2"><Label htmlFor="s-short">Nom court</Label><Input id="s-short" value={form.shortName} onChange={set('shortName')} /></div>
            <div className="flex flex-col gap-2"><Label htmlFor="s-code">Code (unique)</Label><Input id="s-code" required value={form.code} onChange={set('code')} className="font-mono uppercase" /></div>
            <div className="flex flex-col gap-2">
              <Label>Type</Label>
              <Select value={form.kind} onValueChange={(v) => setForm({ ...form, kind: v as School['kind'] })}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{Object.entries(KIND).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-2"><Label htmlFor="s-dir">Directeur</Label><Input id="s-dir" value={form.directorName} onChange={set('directorName')} /></div>
            <div className="flex flex-col gap-2"><Label htmlFor="s-city">Ville</Label><Input id="s-city" value={form.city} onChange={set('city')} /></div>
            <div className="flex flex-col gap-2"><Label htmlFor="s-com">Commune</Label><Input id="s-com" value={form.commune} onChange={set('commune')} /></div>
            <div className="flex flex-col gap-2"><Label htmlFor="s-addr">Adresse</Label><Input id="s-addr" value={form.address} onChange={set('address')} /></div>
            <div className="flex flex-col gap-2"><Label htmlFor="s-phone">Téléphone</Label><Input id="s-phone" value={form.phone} onChange={set('phone')} /></div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit" disabled={pending}>Créer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
