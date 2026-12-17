'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { Layers3, Plus, Settings2 } from 'lucide-react'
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
import { useAction } from '@/lib/hooks/use-school'
import { formatDate } from '@/lib/utils/format'
import { ESTABLISHMENT_MANAGEMENT_NETWORKS, ESTABLISHMENT_PUBLIC_CONVENTIONNE_STATUS } from '@/types/domain'
import type { EstablishmentManagementNetwork, EstablishmentProfileOption, EstablishmentProfileOptionField } from '@/types/domain'
import { AcademicSetupDialog } from '@/components/tenancy/academic-setup-dialog'

export default function PlatformSchoolsPage() {
  const { data, isLoading, error, mutate } = useSWR(['establishments'], () => tenancyService.establishments())
  const profileOptions = useSWR(['establishment-profile-options'], () => tenancyService.establishmentProfileOptions())
  const [creating, setCreating] = useState(false)
  const [configuring, setConfiguring] = useState<EstablishmentSummary | null>(null)
  const [managingProfileOptions, setManagingProfileOptions] = useState(false)
  const [configuringAcademic, setConfiguringAcademic] = useState<EstablishmentSummary | null>(null)

  const columns: Column<EstablishmentSummary>[] = [
    { id: 'name', header: 'Établissement', value: (establishment) => establishment.name, sortable: true, className: 'w-[24%] whitespace-normal', cell: (establishment) => <span className="break-words font-medium">{establishment.name}</span> },
    { id: 'organization', header: 'Organisation', value: (establishment) => establishment.organizationName, sortable: true, className: 'w-[14%] whitespace-normal', cell: (establishment) => <span className="break-words">{establishment.organizationName}</span> },
    { id: 'profile', header: 'Profil', value: (establishment) => establishment.profile?.schoolType ?? '', className: 'w-[25%] whitespace-normal', cell: (establishment) => establishment.profile ? <div className="flex flex-col break-words"><span>{establishment.profile.schoolType}</span><span className="text-xs text-muted-foreground">{establishment.profile.administrativeStatus ?? 'Statut non renseigné'}{establishment.profile.managementNetwork ? ` · ${establishment.profile.managementNetwork}` : ''}</span></div> : <span className="text-muted-foreground">À configurer</span> },
    { id: 'academic-structure', header: 'Pédagogie', className: 'w-[16%] whitespace-normal', cell: (establishment) => <Button type="button" variant="outline" size="sm" className="whitespace-normal" onClick={() => setConfiguringAcademic(establishment)}><Layers3 />Années et structure</Button> },
    { id: 'created', header: 'Création', value: (establishment) => establishment.createdAt, className: 'w-[9%] whitespace-normal', cell: (establishment) => <span className="whitespace-nowrap">{formatDate(establishment.createdAt)}</span> },
    { id: 'profile-action', header: '', className: 'w-[12%] whitespace-normal', cell: (establishment) => <Button type="button" variant="outline" size="sm" className="whitespace-normal" onClick={() => setConfiguring(establishment)}>{establishment.profile ? 'Modifier le profil' : 'Configurer le profil'}</Button> },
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
      {configuring && (
        <ConfigureProfileDialog
          key={configuring.id}
          establishment={configuring}
          options={profileOptions.data ?? []}
          optionsLoading={profileOptions.isLoading}
          onOpenChange={(open) => !open && setConfiguring(null)}
        />
      )}
      <ManageProfileOptionsDialog open={managingProfileOptions} onOpenChange={setManagingProfileOptions} />
      {configuringAcademic && (
        <AcademicSetupDialog
          key={configuringAcademic.id}
          establishment={configuringAcademic}
          onOpenChange={(open) => !open && setConfiguringAcademic(null)}
        />
      )}
    </RequirePermission>
  )
}

function CreateEstablishmentDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const organizations = useSWR(['organizations'], () => tenancyService.organizations())
  const { exec, pending } = useAction()
  const [organizationId, setOrganizationId] = useState('')
  const [name, setName] = useState('')
  const [matriculePrefix, setMatriculePrefix] = useState('')
  const [prefixCustomized, setPrefixCustomized] = useState(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const trimmedName = name.trim()
    if (!organizationId || !trimmedName) return

    const created = await exec(
      () => tenancyService.createEstablishment({ organizationId, name: trimmedName, matriculePrefix }),
      { success: 'Établissement créé.', revalidate: ['establishments', 'organizations'] },
    )

    if (created) {
      setOrganizationId('')
      setName('')
      setMatriculePrefix('')
      setPrefixCustomized(false)
      onOpenChange(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Nouvel établissement</DialogTitle>
            <DialogDescription>
              Choisissez son organisation, son nom et le préfixe qui figurera sur les matricules internes des élèves.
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
              onChange={(event) => {
                const value = event.target.value
                setName(value)
                if (!prefixCustomized) setMatriculePrefix(suggestMatriculePrefix(value))
              }}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="establishment-matricule-prefix">Préfixe des matricules</Label>
            <Input
              id="establishment-matricule-prefix"
              required
              minLength={3}
              maxLength={4}
              pattern="[A-Za-z]{3,4}"
              placeholder="Ex. CSB"
              value={matriculePrefix}
              onChange={(event) => {
                setPrefixCustomized(true)
                setMatriculePrefix(event.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4))
              }}
              aria-describedby="establishment-matricule-prefix-help"
            />
            <p id="establishment-matricule-prefix-help" className="text-xs text-muted-foreground">3 ou 4 lettres. Botangi en suggère un à partir du nom; vous pouvez le modifier.</p>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit" disabled={pending || !organizationId || !/^[A-Z]{3,4}$/.test(matriculePrefix)}>Créer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function suggestMatriculePrefix(name: string): string {
  const normalizedName = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
  const words = normalizedName.match(/[A-Z0-9]+/g) ?? []
  let prefix = words.slice(0, 4).map((word) => word[0]).join('')

  if (prefix.length < 3) prefix = words.join('').slice(0, 4)

  return prefix.length >= 3 ? prefix.slice(0, 4) : prefix.padEnd(3, 'X')
}

function ConfigureProfileDialog({
  establishment,
  options,
  optionsLoading,
  onOpenChange,
}: {
  establishment: EstablishmentSummary
  options: EstablishmentProfileOption[]
  optionsLoading: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { exec, pending } = useAction()
  const [schoolType, setSchoolType] = useState(establishment.profile?.schoolType ?? '')
  const [administrativeStatus, setAdministrativeStatus] = useState(establishment.profile?.administrativeStatus ?? '')
  const [managementNetwork, setManagementNetwork] = useState(establishment.profile?.managementNetwork ?? '')
  const requiresManagementNetwork = administrativeStatus === ESTABLISHMENT_PUBLIC_CONVENTIONNE_STATUS
  const applicableOptions = options.filter((option) => option.organizationId === null || option.organizationId === establishment.organizationId)
  const optionsFor = (field: EstablishmentProfileOptionField, currentValue: string) => {
    const fieldOptions = applicableOptions.filter((option) => option.field === field)
    if (currentValue && !fieldOptions.some((option) => option.label === currentValue)) {
      fieldOptions.push({
        id: `legacy-${establishment.id}-${field}`,
        organizationId: establishment.organizationId,
        organizationName: establishment.organizationName,
        field,
        label: currentValue,
        isActive: false,
      })
    }
    return fieldOptions
  }
  const schoolTypeOptions = optionsFor('school_type', schoolType)
  const administrativeStatusOptions = optionsFor('administrative_status', administrativeStatus)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const trimmedType = schoolType.trim()
    if (!trimmedType) return

    const saved = await exec(
      () => tenancyService.saveEstablishmentProfile({
        establishmentId: establishment.id,
        schoolType: trimmedType,
        administrativeStatus: administrativeStatus === '__none__' ? null : administrativeStatus.trim() || null,
        managementNetwork: requiresManagementNetwork ? managementNetwork as EstablishmentManagementNetwork : null,
      }),
      { success: 'Profil enregistré.', revalidate: ['establishments'] },
    )

    if (saved) onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle className="leading-snug">Profil de {establishment.name}</DialogTitle>
            <DialogDescription>
              Choisissez le type d’établissement et son statut administratif. Botangi propose une structure lors de la création d’une année; si le profil est ajouté après coup, seule l’année active encore vide est préremplie.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label>Type d’établissement</Label>
            <Select value={schoolType} onValueChange={(value) => setSchoolType(value ?? '')}>
              <SelectTrigger className="w-full"><SelectValue placeholder="Choisir un type…" /></SelectTrigger>
              <SelectContent>
                {schoolTypeOptions.map((option) => (
                  <SelectItem key={option.id} value={option.label} disabled={!option.isActive && schoolType !== option.label}>
                    {option.label}{!option.isActive ? ' (désactivé)' : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {!optionsLoading && schoolTypeOptions.length === 0 && (
              <p className="text-xs text-muted-foreground">Aucun type actif. Ajoutez un choix dans « Options de profil ».</p>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <Label>Statut administratif</Label>
            <Select value={administrativeStatus} onValueChange={(value) => {
              const nextStatus = value ?? ''
              setAdministrativeStatus(nextStatus)
              if (nextStatus !== ESTABLISHMENT_PUBLIC_CONVENTIONNE_STATUS) setManagementNetwork('')
            }}>
              <SelectTrigger className="w-full"><SelectValue placeholder="Choisir un statut…" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">Non renseigné</SelectItem>
                {administrativeStatusOptions.map((option) => (
                  <SelectItem key={option.id} value={option.label} disabled={!option.isActive && administrativeStatus !== option.label}>
                    {option.label}{!option.isActive ? ' (désactivé)' : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {requiresManagementNetwork && (
            <div className="flex flex-col gap-2">
              <Label>Réseau de gestion</Label>
              <Select value={managementNetwork} onValueChange={(value) => setManagementNetwork(value ?? '')}>
                <SelectTrigger className="w-full"><SelectValue placeholder="Choisir un réseau…" /></SelectTrigger>
                <SelectContent>
                  {ESTABLISHMENT_MANAGEMENT_NETWORKS.map((network) => (
                    <SelectItem key={network.code} value={network.code}>{network.code} — {network.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">Le sigle du réseau sera enregistré avec le profil de l’établissement.</p>
            </div>
          )}
          {optionsLoading && <p className="text-xs text-muted-foreground">Chargement des choix…</p>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit" disabled={pending || optionsLoading || !schoolType.trim() || schoolTypeOptions.length === 0 || (requiresManagementNetwork && !managementNetwork)}>Enregistrer le profil</Button>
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
