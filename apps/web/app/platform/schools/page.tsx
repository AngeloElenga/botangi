'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { Plus, Settings2 } from 'lucide-react'
import { PageHeader } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { DataTable, type Column } from '@/components/tables/data-table'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { tenancyService, type EstablishmentSummary } from '@/features/tenancy/service'
import { EstablishmentLocationFields } from '@/components/common/establishment-location-fields'
import { emptyEstablishmentLocationDraft, toEstablishmentLocationInput, type EstablishmentLocationDraft } from '@/features/geography/service'
import { useAction } from '@/lib/hooks/use-school'
import { formatDate } from '@/lib/utils/format'
import type { EstablishmentProfileOption, EstablishmentProfileOptionField } from '@/types/domain'
import { EstablishmentLogo } from '@/components/common/establishment-logo'

export default function PlatformSchoolsPage() {
  const { data, isLoading, error, mutate } = useSWR(['establishments'], () => tenancyService.establishments())
  const [creating, setCreating] = useState(false)
  const [managingProfileOptions, setManagingProfileOptions] = useState(false)

  const columns: Column<EstablishmentSummary>[] = [
    { id: 'name', header: 'Établissement', value: (establishment) => establishment.name, sortable: true, className: 'w-[24%] whitespace-normal', cell: (establishment) => <div className="flex items-center gap-2 break-words"><EstablishmentLogo name={establishment.name} logoUrl={establishment.logoUrl} className="size-9 rounded-md" /><div className="flex min-w-0 flex-col"><span className="font-medium">{establishment.name}</span><span className="font-mono text-xs text-muted-foreground">{establishment.code ?? 'Code en attente'}</span></div></div> },
    { id: 'organization', header: 'Organisation', value: (establishment) => establishment.organizationName, sortable: true, className: 'w-[14%] whitespace-normal', cell: (establishment) => <span className="break-words">{establishment.organizationName}</span> },
    { id: 'location', header: 'Localisation', value: (establishment) => [establishment.quartier, establishment.commune, establishment.city, establishment.province].filter(Boolean).join(', '), className: 'w-[18%] whitespace-normal', cell: (establishment) => <span className="break-words">{[establishment.quartier, establishment.commune, establishment.city, establishment.province].filter(Boolean).join(', ') || 'Non renseignée'}</span> },
    { id: 'profile', header: 'Profil', value: (establishment) => establishment.profile?.schoolType ?? '', className: 'w-[25%] whitespace-normal', cell: (establishment) => establishment.profile ? <div className="flex flex-col break-words"><span>{establishment.profile.schoolType}</span><span className="text-xs text-muted-foreground">{establishment.profile.administrativeStatus ?? 'Statut non renseigné'}{establishment.profile.managementNetwork ? ` · ${establishment.profile.managementNetwork}` : ''}</span></div> : <span className="text-muted-foreground">À configurer</span> },
    { id: 'created', header: 'Création', value: (establishment) => establishment.createdAt, className: 'w-[9%] whitespace-normal', cell: (establishment) => <span className="whitespace-nowrap">{formatDate(establishment.createdAt)}</span> },
  ]

  return (
    <RequirePermission permission="platform.organizations.manage">
      <PageHeader
        title="Établissements"
        description="Chaque établissement appartient à une organisation. Son profil peut être adapté à ses propres appellations et règles."
        actions={(
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setManagingProfileOptions(true)}><Settings2 />Options de profil</Button>
            <Button onClick={() => setCreating(true)}><Plus />Nouvel établissement</Button>
          </div>
        )}
      />
      <DataTable
        data={data}
        isLoading={isLoading}
        error={error}
        onRetry={mutate}
        columns={columns}
        tableClassName="table-fixed"
        getRowId={(establishment) => establishment.id}
        exportName="etablissements"
        emptyDescription="Créez d'abord une organisation, puis ajoutez-y un établissement."
      />
      <CreateEstablishmentDialog open={creating} onOpenChange={setCreating} />
      <ManageProfileOptionsDialog open={managingProfileOptions} onOpenChange={setManagingProfileOptions} />
    </RequirePermission>
  )
}

function CreateEstablishmentDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const organizations = useSWR(['organizations'], () => tenancyService.organizations())
  const { exec, pending } = useAction()
  const [organizationId, setOrganizationId] = useState('')
  const [name, setName] = useState('')
  const [location, setLocation] = useState<EstablishmentLocationDraft>(emptyEstablishmentLocationDraft)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const trimmedName = name.trim()
    if (!organizationId || !trimmedName) return

    const created = await exec(
      () => tenancyService.createEstablishment({ organizationId, name: trimmedName, ...toEstablishmentLocationInput(location) }),
      { success: 'Établissement créé.', revalidate: ['establishments', 'organizations'] },
    )

    if (created) {
      setOrganizationId('')
      setName('')
      setLocation(emptyEstablishmentLocationDraft)
      onOpenChange(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Nouvel établissement</DialogTitle>
            <DialogDescription>
              Choisissez l’organisation et le nom. Botangi attribuera automatiquement un code unique à l’établissement.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label>Organisation</Label>
            <Select value={organizationId} onValueChange={(value) => setOrganizationId(value ?? '')}>
              <SelectTrigger className="w-full"><SelectValue placeholder="Choisir…" /></SelectTrigger>
              <SelectContent>
                {organizations.data?.map((organization) => (
                  <SelectItem key={organization.id} value={organization.id}>{organization.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {organizations.data?.length === 0 && (
              <p className="text-xs text-muted-foreground">Aucune organisation n’est encore enregistrée.</p>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="establishment-name">Nom de l’établissement</Label>
            <Input
              id="establishment-name"
              required
              maxLength={255}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <EstablishmentLocationFields value={location} onChange={setLocation} />
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit" disabled={pending || !organizationId || !name.trim()}>Créer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function ManageProfileOptionsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const optionsQuery = useSWR(['establishment-profile-options'], () => tenancyService.establishmentProfileOptions())
  const organizationsQuery = useSWR(['organizations'], () => tenancyService.organizations())
  const { exec, pending } = useAction()
  const [field, setField] = useState<EstablishmentProfileOptionField>('school_type')
  const [scope, setScope] = useState<'global' | 'organization'>('global')
  const [organizationId, setOrganizationId] = useState('')
  const [label, setLabel] = useState('')

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const trimmedLabel = label.trim()
    if (!trimmedLabel || (scope === 'organization' && !organizationId)) return

    const created = await exec(
      () => tenancyService.createEstablishmentProfileOption({
        organizationId: scope === 'organization' ? organizationId : null,
        field,
        label: trimmedLabel,
      }),
      { success: 'Choix ajouté.', revalidate: ['establishment-profile-options'] },
    )

    if (created) setLabel('')
  }

  const options = [...(optionsQuery.data ?? [])].sort((left, right) => {
    const fieldOrder = left.field.localeCompare(right.field)
    return fieldOrder || left.label.localeCompare(right.label)
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Options de profil</DialogTitle>
          <DialogDescription>
            Ajoutez les choix une fois, puis sélectionnez-les sur les profils. Désactiver un choix ne modifie pas les profils déjà enregistrés.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-3 rounded-lg border p-3 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label>Champ concerné</Label>
            <Select value={field} onValueChange={(value) => setField(value === 'administrative_status' ? value : 'school_type')}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="school_type">Type d’établissement</SelectItem>
                <SelectItem value="administrative_status">Statut administratif</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-2">
            <Label>Disponibilité du choix</Label>
            <Select value={scope} onValueChange={(value) => setScope(value === 'organization' ? value : 'global')}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="global">Tous les établissements</SelectItem>
                <SelectItem value="organization">Une organisation</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {scope === 'organization' && (
            <div className="flex flex-col gap-2 sm:col-span-2">
              <Label>Organisation</Label>
              <Select value={organizationId} onValueChange={(value) => setOrganizationId(value ?? '')}>
                <SelectTrigger className="w-full"><SelectValue placeholder="Choisir une organisation…" /></SelectTrigger>
                <SelectContent>
                  {organizationsQuery.data?.map((organization) => (
                    <SelectItem key={organization.id} value={organization.id}>{organization.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="flex flex-col gap-2 sm:col-span-2">
            <Label htmlFor="profile-option-label">Libellé du choix</Label>
            <Input id="profile-option-label" required maxLength={255} value={label} onChange={(event) => setLabel(event.target.value)} />
          </div>
          <div className="sm:col-span-2 sm:flex sm:justify-end">
            <Button type="submit" disabled={pending || !label.trim() || (scope === 'organization' && !organizationId)}><Plus />Ajouter le choix</Button>
          </div>
        </form>
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">Choix enregistrés</h3>
          {optionsQuery.isLoading && <p className="text-sm text-muted-foreground">Chargement des choix…</p>}
          {!optionsQuery.isLoading && options.length === 0 && <p className="text-sm text-muted-foreground">Aucun choix disponible.</p>}
          {options.map((option) => (
            <ProfileOptionRow key={option.id} option={option} />
          ))}
        </div>
        <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>Fermer</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ProfileOptionRow({ option }: { option: EstablishmentProfileOption }) {
  const { exec, pending } = useAction()
  const fieldLabel = option.field === 'school_type' ? 'Type' : 'Statut'
  const scopeLabel = option.organizationName ?? 'Tous les établissements'

  const toggleActive = () => exec(
    () => tenancyService.setEstablishmentProfileOptionActive(option.id, !option.isActive),
    { success: option.isActive ? 'Choix désactivé.' : 'Choix réactivé.', revalidate: ['establishment-profile-options'] },
  )

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
      <div className="min-w-0">
        <p className="truncate font-medium">{option.label}</p>
        <p className="text-xs text-muted-foreground">{fieldLabel} · {scopeLabel}</p>
      </div>
      <div className="flex items-center gap-2">
        <Badge variant={option.isActive ? 'secondary' : 'outline'}>{option.isActive ? 'Actif' : 'Désactivé'}</Badge>
        <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => void toggleActive()}>
          {option.isActive ? 'Désactiver' : 'Réactiver'}
        </Button>
      </div>
    </div>
  )
}
