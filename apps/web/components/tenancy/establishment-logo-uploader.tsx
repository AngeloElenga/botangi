'use client'

import { useEffect, useRef, useState } from 'react'
import { ImagePlus, Trash2 } from 'lucide-react'
import { EstablishmentLogo } from '@/components/common/establishment-logo'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { tenancyService } from '@/features/tenancy/service'
import { useAction } from '@/lib/hooks/use-school'

const MAX_LOGO_BYTES = 2 * 1024 * 1024
const ACCEPTED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp'])

export function EstablishmentLogoUploader({
  establishmentId,
  name,
  logoUrl,
  onSaved,
}: {
  establishmentId: string
  name: string
  logoUrl?: string | null
  onSaved?: () => void | Promise<void>
}) {
  const { exec, pending } = useAction()
  const inputRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [validationMessage, setValidationMessage] = useState('')

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null)
      return
    }

    const url = URL.createObjectURL(file)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  const selectFile = (selected: File | undefined) => {
    setValidationMessage('')
    if (!selected) {
      setFile(null)
      return
    }
    const supportedExtension = /\.(png|jpe?g|webp)$/i.test(selected.name)
    if (!ACCEPTED_TYPES.has(selected.type) && !supportedExtension) {
      setFile(null)
      setValidationMessage('Choisissez une image PNG, JPG ou WEBP.')
      return
    }
    if (selected.size > MAX_LOGO_BYTES) {
      setFile(null)
      setValidationMessage('Le logo ne doit pas dépasser 2 Mo.')
      return
    }
    setFile(selected)
  }

  const save = async () => {
    if (!file) return
    const result = await exec(
      () => tenancyService.uploadEstablishmentLogo(establishmentId, file),
      { success: 'Le logo de l’établissement a été enregistré.', revalidate: ['establishments', 'schools'] },
    )
    if (result) {
      setFile(null)
      if (inputRef.current) inputRef.current.value = ''
      await onSaved?.()
    }
  }

  const remove = () => exec(
    () => tenancyService.deleteEstablishmentLogo(establishmentId),
    { success: 'Le logo a été retiré.', revalidate: ['establishments', 'schools'] },
  ).then(async (result) => {
    if (result) {
      setFile(null)
      if (inputRef.current) inputRef.current.value = ''
      await onSaved?.()
    }
  })

  return (
    <div className="flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center">
      <EstablishmentLogo name={name} logoUrl={previewUrl ?? logoUrl} className="size-16 rounded-lg" />
      <div className="min-w-0 flex-1 space-y-2">
        <Label htmlFor="establishment-logo">Logo officiel</Label>
        <Input
          ref={inputRef}
          id="establishment-logo"
          type="file"
          accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
          disabled={pending}
          onChange={(event) => selectFile(event.target.files?.[0])}
        />
        <p className="text-xs text-muted-foreground">PNG, JPG ou WEBP · 2 Mo maximum. L’aperçu apparaît avant l’enregistrement.</p>
        {validationMessage && <p role="alert" className="text-xs text-destructive">{validationMessage}</p>}
      </div>
      <div className="flex flex-wrap gap-2 sm:justify-end">
        <Button type="button" size="sm" onClick={() => void save()} disabled={!file || pending}>
          <ImagePlus data-icon="inline-start" />{pending ? 'Enregistrement…' : 'Enregistrer le logo'}
        </Button>
        {logoUrl && !previewUrl && (
          <Button type="button" size="sm" variant="outline" onClick={() => void remove()} disabled={pending}>
            <Trash2 data-icon="inline-start" />Supprimer
          </Button>
        )}
      </div>
    </div>
  )
}
