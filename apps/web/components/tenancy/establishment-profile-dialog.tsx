'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { tenancyService, type EstablishmentSummary } from '@/features/tenancy/service'
import { useAction } from '@/lib/hooks/use-school'
import { ESTABLISHMENT_MANAGEMENT_NETWORKS, ESTABLISHMENT_PUBLIC_CONVENTIONNE_STATUS } from '@/types/domain'
import type { EstablishmentManagementNetwork, EstablishmentProfileOptionField } from '@/types/domain'

export function EstablishmentProfileDialog({
  establishment,
  open,
  onOpenChange,
}: {
  establishment: EstablishmentSummary
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const profileOptions = useSWR(
    open ? ['establishment-profile-options', establishment.id] : null,
    () => tenancyService.establishmentProfileOptions(establishment.id),
  )
  const { exec, pending } = useAction()
  const [schoolType, setSchoolType] = useState(establishment.profile?.schoolType ?? '')
  const [administrativeStatus, setAdministrativeStatus] = useState(establishment.profile?.administrativeStatus ?? '')
  const [managementNetwork, setManagementNetwork] = useState(establishment.profile?.managementNetwork ?? '')
  const requiresManagementNetwork = administrativeStatus === ESTABLISHMENT_PUBLIC_CONVENTIONNE_STATUS
  const optionsFor = (field: EstablishmentProfileOptionField, currentValue: string) => {
    const fieldOptions = (profileOptions.data ?? []).filter((option) => option.field === field)
    if (currentValue && !fieldOptions.some((option) => option.label === currentValue)) {
      fieldOptions.push({
        id: `current-${establishment.id}-${field}`,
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
      { success: 'Profil enregistré.', revalidate: ['establishment-profile-options'] },
    )

    if (saved) onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-2rem)] max-w-xl">
        <form onSubmit={submit} className="flex min-w-0 flex-col gap-4">
          <DialogHeader>
            <DialogTitle className="leading-snug">Profil de {establishment.name}</DialogTitle>
            <DialogDescription>
              Choisissez le type et le statut administratif de votre établissement. Botangi propose ensuite une structure scolaire de départ; vous pourrez l’adapter à votre offre réelle.
            </DialogDescription>
          </DialogHeader>
          <div className="flex min-w-0 flex-col gap-2">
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
            {!profileOptions.isLoading && schoolTypeOptions.length === 0 && (
              <p className="text-xs text-muted-foreground">Aucun type actif n’est configuré. Contactez le support BOTANGI.</p>
            )}
          </div>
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
              <p className="text-xs text-muted-foreground">Le sigle officiel sera associé au profil de l’établissement.</p>
            </div>
          )}
          {profileOptions.isLoading && <p className="text-xs text-muted-foreground">Chargement des choix…</p>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit" disabled={pending || profileOptions.isLoading || !schoolType.trim() || schoolTypeOptions.length === 0 || (requiresManagementNetwork && !managementNetwork)}>Enregistrer le profil</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
