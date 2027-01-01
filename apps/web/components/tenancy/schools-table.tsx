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
import { EstablishmentProfileDialog } from '@/components/tenancy/establishment-profile-dialog'
import { tenancyService, type EstablishmentSummary, type SchoolWithMetrics } from '@/features/tenancy/service'
import { useAction } from '@/lib/hooks/use-school'
import { formatMoney, formatNumber, formatPercent } from '@/lib/utils/format'
import { EstablishmentLocationFields } from '@/components/common/establishment-location-fields'
import { emptyEstablishmentLocationDraft, toEstablishmentLocationInput, type EstablishmentLocationDraft } from '@/features/geography/service'
import { EditEstablishmentDialog } from '@/components/tenancy/edit-establishment-dialog'
import type { School } from '@/types/domain'
import { EstablishmentLogo } from '@/components/common/establishment-logo'

const KIND: Record<string, string> = { maternelle: 'Maternelle', primaire: 'Primaire', secondaire: 'Secondaire', complexe: 'Complexe scolaire', itm: 'Institut technique' }
type EstablishmentProfileTarget = Pick<EstablishmentSummary, 'id' | 'organizationId' | 'name' | 'profile' | 'logoUrl'>

/** Shared by the platform (all organizations) and organization (own schools) spaces */
export function SchoolsTable({ organizationId, canManage, canSuspend }: { organizationId?: string; canManage: boolean; canSuspend: boolean }) {
  const { data, isLoading, error, mutate } = useSWR(['schools', organizationId ?? 'all'], () => tenancyService.schoolsWithMetrics(organizationId))
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<SchoolWithMetrics | null>(null)
  const [suspending, setSuspending] = useState<SchoolWithMetrics | null>(null)
  const [configuringProfile, setConfiguringProfile] = useState<EstablishmentProfileTarget | null>(null)
  const { exec, pending } = useAction()

  const columns: Column<SchoolWithMetrics>[] = [
    { id: 'name', header: 'Établissement', value: (r) => r.name, sortable: true, cell: (r) => <div className="flex items-center gap-2"><EstablishmentLogo name={r.name} logoUrl={r.logoUrl} className="size-9 rounded-md" /><div className="flex min-w-0 flex-col"><span className="font-medium">{r.name}</span><span className="font-mono text-xs text-muted-foreground">{r.code} · {KIND[r.kind] ?? r.kind}</span></div></div> },
    ...(organizationId ? [] : [{ id: 'org', header: 'Organisation', value: (r: SchoolWithMetrics) => r.organizationName, hideOnMobile: true, cell: (r: SchoolWithMetrics) => r.organizationName }]),
    { id: 'loc', header: 'Localisation', value: (r) => [r.quartier, r.commune, r.city, r.province].filter(Boolean).join(', '), hideOnMobile: true, cell: (r) => [r.quartier, r.commune, r.city, r.province].filter(Boolean).join(', ') || 'Non renseignée' },
    { id: 'students', header: 'Élèves', align: 'right', value: (r) => r.metricsAvailable === false ? -1 : r.metrics.students, sortable: true, cell: (r) => <span className="font-mono">{r.metricsAvailable === false ? '—' : formatNumber(r.metrics.students)}</span> },
    { id: 'att', header: 'Présence du jour', align: 'right', value: (r) => r.metricsAvailable === false ? -1 : r.metrics.attendanceRate, sortable: true, hideOnMobile: true, cell: (r) => <span className="font-mono">{r.metricsAvailable === false ? '—' : formatPercent(r.metrics.attendanceRate)}</span> },
    {
      id: 'coll', header: 'Recouvrement', value: (r) => r.metricsAvailable === false ? -1 : r.metrics.collectionRate, sortable: true,
      cell: (r) => (
        <div className="flex min-w-28 flex-col gap-1">
          {r.metricsAvailable === false ? <span className="text-sm text-muted-foreground">—</span> : <>
            <span className="font-mono text-xs">{formatPercent(r.metrics.collectionRate, 0)} · {formatMoney(r.metrics.collected)}</span>
            <Progress value={r.metrics.collectionRate} className="h-1.5" aria-label="Taux de recouvrement" />
          </>}
        </div>
      ),
    },
    { id: 'director', header: 'Directeur', value: (r) => r.directorName, hideOnMobile: true, cell: (r) => r.directorName },
    { id: 'status', header: 'Statut', value: (r) => r.status, cell: (r) => <Status value={r.status} /> },
    ...(canManage || canSuspend
      ? [{
          id: 'actions', header: '', cell: (r: SchoolWithMetrics) => (
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label="Actions" />}><MoreHorizontal /></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {canManage && organizationId && <DropdownMenuItem onSelect={() => setEditing(r)}>Modifier les informations</DropdownMenuItem>}
                {canSuspend && r.status === 'active' ? (
                  <DropdownMenuItem variant="destructive" onSelect={() => setSuspending(r)}>Suspendre</DropdownMenuItem>
                ) : canSuspend ? (
                  <DropdownMenuItem disabled={pending} onSelect={() => exec(() => tenancyService.setSchoolStatus(r.id, 'active'), { success: 'Établissement réactivé.', revalidate: ['schools'] })}>Réactiver</DropdownMenuItem>
                ) : null}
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
      {canManage && <CreateSchoolDialog open={creating} onOpenChange={setCreating} organizationId={organizationId} onCreated={organizationId ? (school) => setConfiguringProfile({ id: school.id, organizationId: school.organizationId, name: school.name, profile: school.profile ?? null, logoUrl: school.logoUrl }) : undefined} />}
      {configuringProfile && <EstablishmentProfileDialog establishment={configuringProfile} open onOpenChange={(open) => !open && setConfiguringProfile(null)} />}
      {organizationId && <EditEstablishmentDialog establishment={editing} mode="organization" open={!!editing} onOpenChange={(open) => !open && setEditing(null)} />}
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

function CreateSchoolDialog({ open, onOpenChange, organizationId, onCreated }: { open: boolean; onOpenChange: (v: boolean) => void; organizationId?: string; onCreated?: (establishment: School) => void }) {
  const orgs = useSWR(organizationId ? null : ['organizations'], () => tenancyService.organizations())
  const { exec, pending } = useAction()
  const empty = { organizationId: organizationId ?? '', name: '' }
  const [form, setForm] = useState(empty)
  const [location, setLocation] = useState<EstablishmentLocationDraft>(emptyEstablishmentLocationDraft)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.organizationId || !form.name.trim()) return
    const created = await exec(() => tenancyService.createSchool({ organizationId: form.organizationId, name: form.name.trim(), ...toEstablishmentLocationInput(location) }), { success: 'Établissement créé avec son code Botangi et son essai gratuit.', revalidate: ['schools', 'organizations'] })
    if (created) { setForm(empty); setLocation(emptyEstablishmentLocationDraft); onOpenChange(false); onCreated?.(created) }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Nouvel établissement</DialogTitle>
            <DialogDescription>Botangi attribuera automatiquement un code unique. Chaque établissement dispose de ses propres données et de son essai gratuit.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            {!organizationId && (
              <div className="flex flex-col gap-2 sm:col-span-2">
                <Label>Organisation</Label>
                <Select value={form.organizationId} onValueChange={(v) => setForm({ ...form, organizationId: v ?? '' })}>
                  <SelectTrigger className="w-full"><SelectValue placeholder="Choisir…" /></SelectTrigger>
                  <SelectContent>{orgs.data?.map((o) => <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            )}
            <div className="flex flex-col gap-2 sm:col-span-2">
              <Label htmlFor="s-name">Nom de l’établissement</Label>
              <Input id="s-name" required maxLength={255} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
            </div>
            <p className="text-sm text-muted-foreground sm:col-span-2">Le code unique est généré par Botangi après la création. Vous pourrez configurer le profil scolaire et l’année dans l’espace de l’établissement.</p>
          </div>
          <EstablishmentLocationFields value={location} onChange={setLocation} />
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit" disabled={pending}>Créer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
