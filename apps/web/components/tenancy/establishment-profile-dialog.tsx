'use client'

import { useEffect, useState } from 'react'
import useSWR from 'swr'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { tenancyService, type AcademicModuleDefinition, type EstablishmentSummary } from '@/features/tenancy/service'
import { useAction } from '@/lib/hooks/use-school'
import { ESTABLISHMENT_MANAGEMENT_NETWORKS, ESTABLISHMENT_PUBLIC_CONVENTIONNE_STATUS } from '@/types/domain'
import type { EstablishmentManagementNetwork, EstablishmentProfileOptionField } from '@/types/domain'
import { useAuth } from '@/lib/auth/auth-context'
import { EstablishmentLogoUploader } from '@/components/tenancy/establishment-logo-uploader'

export function EstablishmentProfileDialog({
  establishment,
  open,
  onOpenChange,
}: {
  establishment: Pick<EstablishmentSummary, 'id' | 'organizationId' | 'name' | 'profile' | 'logoUrl'>
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const profileOptions = useSWR(
    open ? ['establishment-profile-options', establishment.id] : null,
    () => tenancyService.establishmentProfileOptions(establishment.id),
  )
  const moduleCatalog = useSWR(
    open ? ['academic-module-catalog', establishment.id] : null,
    () => tenancyService.academicModuleCatalog(establishment.id),
  )
  const { exec, pending } = useAction()
  const { can, refresh } = useAuth()
  const [selectedModules, setSelectedModules] = useState<string[]>(establishment.profile?.academicModules ?? [])
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string[]>>(establishment.profile?.academicOptions ?? {})
  const [customOptions, setCustomOptions] = useState<Record<string, string[]>>(establishment.profile?.customAcademicOptions ?? {})
  const [customDrafts, setCustomDrafts] = useState<Record<string, string>>({})
  const [administrativeStatus, setAdministrativeStatus] = useState(establishment.profile?.administrativeStatus ?? '')
  const [managementNetwork, setManagementNetwork] = useState(establishment.profile?.managementNetwork ?? '')
  const requiresManagementNetwork = administrativeStatus === ESTABLISHMENT_PUBLIC_CONVENTIONNE_STATUS

  useEffect(() => {
    if (!open) return
    const initial = initialProfileSelection(establishment.profile?.schoolType, establishment.profile?.academicModules ?? [])
    setSelectedModules(initial.modules)
    const savedOptions = establishment.profile?.academicOptions ?? {}
    setSelectedOptions(Object.keys(savedOptions).length > 0 ? savedOptions : initial.options)
    setCustomOptions(establishment.profile?.customAcademicOptions ?? {})
    setCustomDrafts({})
    setAdministrativeStatus(establishment.profile?.administrativeStatus ?? '')
    setManagementNetwork(establishment.profile?.managementNetwork ?? '')
  }, [establishment.id, establishment.profile, open])

  const optionsFor = (field: EstablishmentProfileOptionField, currentValue: string) => {
    const fieldOptions = (profileOptions.data ?? []).filter((option) => option.field === field)
    if (currentValue && !fieldOptions.some((option) => option.label === currentValue)) {
      fieldOptions.push({
        id: `current-${establishment.id}-${field}`,
        organizationId: establishment.organizationId,
        organizationName: null,
        field,
        label: currentValue,
        isActive: false,
      })
    }

    return fieldOptions
  }
  const administrativeStatusOptions = optionsFor('administrative_status', administrativeStatus)
  const selectedModuleDefinitions = (moduleCatalog.data ?? []).filter((module) => selectedModules.includes(module.id))
  const schoolType = selectedModuleDefinitions.length === 1
    ? selectedModuleDefinitions[0].profileLabel
    : selectedModuleDefinitions.length > 1
      ? `Complexe scolaire (${selectedModuleDefinitions.map((module) => module.label).join(', ')})`
      : ''
  const hasMissingOptions = selectedModuleDefinitions.some((module) =>
    Boolean(module.options?.length)
      && !(selectedOptions[module.id]?.length)
      && !(customOptions[module.id]?.length),
  )

  const toggleModule = (moduleId: string) => {
    setSelectedModules((current) => current.includes(moduleId)
      ? current.filter((id) => id !== moduleId)
      : [...current, moduleId])
  }

  const toggleOption = (moduleId: string, optionId: string) => {
    setSelectedOptions((current) => {
      const values = current[moduleId] ?? []
      return {
        ...current,
        [moduleId]: values.includes(optionId) ? values.filter((id) => id !== optionId) : [...values, optionId],
      }
    })
  }

  const addCustomOption = (moduleId: string) => {
    const label = (customDrafts[moduleId] ?? '').trim()
    if (!label) return
    setCustomOptions((current) => ({
      ...current,
      [moduleId]: current[moduleId]?.some((value) => value.toLocaleLowerCase() === label.toLocaleLowerCase())
        ? current[moduleId]
        : [...(current[moduleId] ?? []), label],
    }))
    setCustomDrafts((current) => ({ ...current, [moduleId]: '' }))
  }

  const removeCustomOption = (moduleId: string, label: string) => {
    setCustomOptions((current) => ({ ...current, [moduleId]: (current[moduleId] ?? []).filter((value) => value !== label) }))
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!selectedModules.length || hasMissingOptions) return

    const saved = await exec(
      () => tenancyService.saveEstablishmentProfile({
        establishmentId: establishment.id,
        schoolType,
        administrativeStatus: administrativeStatus === '__none__' ? null : administrativeStatus.trim() || null,
        managementNetwork: requiresManagementNetwork ? managementNetwork as EstablishmentManagementNetwork : null,
        academicModules: selectedModules,
        academicOptions: selectedOptions,
        customAcademicOptions: customOptions,
      }),
      { success: 'Profil et modules pédagogiques enregistrés.', revalidate: ['establishment-profile-options', 'schools', 'establishments'] },
    )

    if (saved) onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] w-[calc(100vw-2rem)] max-w-4xl overflow-y-auto">
        <form onSubmit={submit} className="flex min-w-0 flex-col gap-4">
          <DialogHeader>
            <DialogTitle className="leading-snug">Profil pédagogique de {establishment.name}</DialogTitle>
            <DialogDescription>
              Combinez les cycles et filières réellement organisés par l’établissement. Les choix alimentent le modèle de l’année active et les prochaines années.
            </DialogDescription>
          </DialogHeader>
          {can('settings.manage') && <EstablishmentLogoUploader establishmentId={establishment.id} name={establishment.name} logoUrl={establishment.logoUrl} onSaved={refresh} />}
          <section className="flex flex-col gap-3 rounded-lg border p-3">
            <div>
              <h3 className="font-medium">Modules scolaires</h3>
              <p className="text-xs text-muted-foreground">Cochez un ou plusieurs modules. Pour ceux qui ont des options, choisissez ensuite uniquement celles ouvertes dans votre école.</p>
            </div>
            {moduleCatalog.isLoading && <p className="text-sm text-muted-foreground">Chargement du catalogue pédagogique…</p>}
            {moduleCatalog.error && <p className="text-sm text-destructive">Impossible de charger le catalogue des modules. Réessayez.</p>}
            <div className="grid gap-2 sm:grid-cols-2">
              {(moduleCatalog.data ?? []).map((module) => (
                <label key={module.id} className="flex items-start gap-3 rounded-md border p-3 text-sm">
                  <input type="checkbox" className="mt-1 size-4 accent-primary" checked={selectedModules.includes(module.id)} onChange={() => toggleModule(module.id)} />
                  <span className="min-w-0"><span className="font-medium">{module.label}</span><span className="mt-1 block text-xs text-muted-foreground">{module.cycleLabel}</span></span>
                </label>
              ))}
            </div>
          </section>

          {selectedModuleDefinitions.filter((module) => module.options?.length).map((module) => (
            <ModuleOptionsSection
              key={module.id}
              module={module}
              selectedOptions={selectedOptions[module.id] ?? []}
              customOptions={customOptions[module.id] ?? []}
              customDraft={customDrafts[module.id] ?? ''}
              onToggleOption={(optionId) => toggleOption(module.id, optionId)}
              onCustomDraftChange={(value) => setCustomDrafts((current) => ({ ...current, [module.id]: value }))}
              onAddCustomOption={() => addCustomOption(module.id)}
              onRemoveCustomOption={(label) => removeCustomOption(module.id, label)}
            />
          ))}

          {selectedModules.length > 0 && (
            <div className="rounded-md bg-muted p-3 text-sm">
              <span className="font-medium">Type calculé : </span>{schoolType}
              <p className="mt-1 text-xs text-muted-foreground">Le nom officiel de l’établissement, par exemple « Complexe Scolaire Kiese 1 », reste inchangé.</p>
            </div>
          )}
          {hasMissingOptions && <p className="text-sm text-destructive">Choisissez au moins une option ou filière dans chaque module concerné, ou ajoutez une option personnalisée.</p>}

          <div className="grid gap-3 rounded-lg border p-3 sm:grid-cols-2">
            <div className="sm:col-span-2"><h3 className="font-medium">Statut administratif</h3><p className="text-xs text-muted-foreground">Le statut et le réseau restent indépendants des modules pédagogiques.</p></div>
            <div className="flex min-w-0 flex-col gap-2">
              <Label>Statut administratif</Label>
              <Select value={administrativeStatus || '__none__'} onValueChange={(value) => {
                const nextStatus = value === '__none__' ? '' : value ?? ''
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
              <div className="flex min-w-0 flex-col gap-2">
                <Label>Réseau de gestion</Label>
                <Select value={managementNetwork} onValueChange={(value) => setManagementNetwork(value ?? '')}>
                  <SelectTrigger className="w-full"><SelectValue placeholder="Choisir un réseau…" /></SelectTrigger>
                  <SelectContent>
                    {ESTABLISHMENT_MANAGEMENT_NETWORKS.map((network) => (
                      <SelectItem key={network.code} value={network.code}>{network.code} — {network.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
          {(profileOptions.isLoading || moduleCatalog.isLoading) && <p className="text-xs text-muted-foreground">Chargement des paramètres…</p>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit" disabled={pending || profileOptions.isLoading || moduleCatalog.isLoading || moduleCatalog.error || !selectedModules.length || hasMissingOptions || (requiresManagementNetwork && !managementNetwork)}>Enregistrer le profil</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function ModuleOptionsSection({
  module,
  selectedOptions,
  customOptions,
  customDraft,
  onToggleOption,
  onCustomDraftChange,
  onAddCustomOption,
  onRemoveCustomOption,
}: {
  module: AcademicModuleDefinition
  selectedOptions: string[]
  customOptions: string[]
  customDraft: string
  onToggleOption: (optionId: string) => void
  onCustomDraftChange: (value: string) => void
  onAddCustomOption: () => void
  onRemoveCustomOption: (label: string) => void
}) {
  const groupedOptions = new Map<string, NonNullable<AcademicModuleDefinition['options']>>()
  for (const option of module.options ?? []) {
    groupedOptions.set(option.section, [...(groupedOptions.get(option.section) ?? []), option])
  }

  return (
    <section className="flex flex-col gap-3 rounded-lg border p-3">
      <div><h3 className="font-medium">Options de {module.label}</h3><p className="text-xs text-muted-foreground">Sélectionnez les options et filières proposées par l’établissement.</p></div>
      <div className="grid gap-3 sm:grid-cols-2">
        {[...groupedOptions.entries()].map(([section, options]) => (
          <fieldset key={section} className="rounded-md border p-3">
            <legend className="px-1 text-sm font-medium">{section}</legend>
            <div className="flex flex-col gap-2">
              {options.map((option) => (
                <label key={option.id} className="flex items-start gap-2 text-sm">
                  <input type="checkbox" className="mt-1 size-4 accent-primary" checked={selectedOptions.includes(option.id)} onChange={() => onToggleOption(option.id)} />
                  <span>{option.label}<span className="block text-xs text-muted-foreground">{option.levels.join(' · ')}</span></span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
      <div className="flex flex-col gap-2 rounded-md bg-muted/50 p-3">
        <Label htmlFor={`custom-${module.id}`}>Option ou filière personnalisée</Label>
        <div className="flex gap-2"><Input id={`custom-${module.id}`} maxLength={120} value={customDraft} onChange={(event) => onCustomDraftChange(event.target.value)} placeholder="Nom de la spécialité" /><Button type="button" variant="outline" disabled={!customDraft.trim()} onClick={onAddCustomOption}>Ajouter</Button></div>
        {customOptions.map((label) => <div key={label} className="flex items-center justify-between gap-2 text-sm"><span>{label}</span><Button type="button" size="sm" variant="ghost" onClick={() => onRemoveCustomOption(label)}>Retirer</Button></div>)}
      </div>
    </section>
  )
}

function initialProfileSelection(schoolType: string | undefined, savedModules: string[]): { modules: string[]; options: Record<string, string[]> } {
  if (savedModules.length > 0) return { modules: savedModules, options: {} }
  const normalized = (schoolType ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const modules = new Set<string>()
  const options: Record<string, string[]> = {}

  if (normalized.includes('complexe scolaire') || normalized.includes('maternelle, primaire et secondaire')) {
    ['maternelle', 'primaire', 'cteb', 'humanites_generales'].forEach((module) => modules.add(module))
    options.humanites_generales = ['biologie_chimie', 'pedagogie_generale']
  } else {
    if (normalized.includes('maternelle')) modules.add('maternelle')
    if (normalized.includes('primaire')) modules.add('primaire')
    if (normalized.includes('secondaire general') || normalized.includes('primaire et secondaire')) {
      modules.add('cteb')
      modules.add('humanites_generales')
      options.humanites_generales = ['biologie_chimie', 'pedagogie_generale']
    }
    if (normalized.includes('itm') || normalized.includes('institut technique medical')) modules.add('itm')
    else if (normalized.includes('technique') || normalized.includes('professionnel')) modules.add('humanites_techniques')
    if (normalized.includes('centre de formation')) modules.add('professionnel_a3')
    if (normalized.includes('superieur') || normalized.includes('universitaire')) modules.add('superieur_lmd')
  }

  return { modules: [...modules], options }
}
