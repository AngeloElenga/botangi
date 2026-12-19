'use client'

import { useEffect, useState } from 'react'
import { EstablishmentLocationFields } from '@/components/common/establishment-location-fields'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { emptyEstablishmentLocationDraft, toEstablishmentLocationInput, type EstablishmentLocationDraft } from '@/features/geography/service'
import { tenancyService } from '@/features/tenancy/service'
import { useAction } from '@/lib/hooks/use-school'

export interface EditableEstablishment {
  id: string
  organizationId: string
  name: string
  provinceId?: string | null
  cityId?: string | null
  communeId?: string | null
  quartierId?: string | null
  locality?: string | null
  communeName?: string | null
  quartierName?: string | null
  address?: string | null
}

type EditMode = 'organization' | 'establishment'

export function EditEstablishmentDialog({
  establishment,
  mode,
  open,
  onOpenChange,
  onSaved,
}: {
  establishment: EditableEstablishment | null
  mode: EditMode
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved?: () => void | Promise<void>
}) {
  const { exec, pending } = useAction()
  const [name, setName] = useState('')
  const [location, setLocation] = useState<EstablishmentLocationDraft>(emptyEstablishmentLocationDraft)

  useEffect(() => {
    if (!open || !establishment) return

    setName(establishment.name)
    setLocation({
      provinceId: establishment.provinceId ?? '',
      cityId: establishment.cityId ?? '',
      communeId: establishment.communeId ?? '',
      quartierId: establishment.quartierId ?? '',
      locality: establishment.locality ?? '',
      communeName: establishment.communeName ?? '',
      quartierName: establishment.quartierName ?? '',
      address: establishment.address ?? '',
    })
  }, [open, establishment])

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!establishment || !name.trim()) return

    const input = {
      establishmentId: establishment.id,
      name: name.trim(),
      ...toEstablishmentLocationInput(location),
    }
    const result = await exec(
      () => mode === 'organization'
        ? tenancyService.updateOrganizationEstablishment({ ...input, organizationId: establishment.organizationId })
        : tenancyService.updateEstablishmentDetails(input),
      { success: 'Les informations de l’établissement ont été mises à jour.', revalidate: ['schools', 'establishments'] },
    )

    if (result) {
      await onSaved?.()
      onOpenChange(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Modifier l’établissement</DialogTitle>
            <DialogDescription>
              Modifiez le nom et la localisation. Le code Botangi et les matricules déjà attribués restent inchangés.
            </DialogDescription>
          </DialogHeader>
          <div className="flex min-w-0 flex-col gap-2">
            <Label htmlFor="edit-establishment-name">Nom de l’établissement</Label>
            <Input id="edit-establishment-name" required maxLength={255} value={name} onChange={(event) => setName(event.target.value)} />
          </div>
          <EstablishmentLocationFields value={location} onChange={setLocation} />
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit" disabled={pending || !name.trim()}>{pending ? 'Enregistrement…' : 'Enregistrer'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
