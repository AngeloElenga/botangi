'use client'

import { useEffect, useRef, useState } from 'react'
import { ImagePlus, Trash2 } from 'lucide-react'
import { EstablishmentLocationFields } from '@/components/common/establishment-location-fields'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { emptyEstablishmentLocationDraft, toEstablishmentLocationInput, type EstablishmentLocationDraft } from '@/features/geography/service'
import { tenancyService, type EstablishmentDirectorCandidate } from '@/features/tenancy/service'
import { ESTABLISHMENT_MANAGEMENT_NETWORKS, ESTABLISHMENT_PUBLIC_CONVENTIONNE_STATUS, type EstablishmentManagementNetwork } from '@/types/domain'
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
  motto?: string | null
  educationAuthority?: string | null
  approvalNumber?: string | null
  secopeNumber?: string | null
  directorName?: string | null
  directorUserId?: string | null
  phone?: string | null
  phoneSecondary?: string | null
  email?: string | null
  statutoryTutelle?: string | null
  network?: EstablishmentManagementNetwork | null
  educationDivision?: string | null
  healthZone?: string | null
  sealUrl?: string | null
  profile?: { academicModules?: string[] } | null
}

type EditMode = 'organization' | 'establishment'

const MAX_SEAL_BYTES = 2 * 1024 * 1024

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
  const sealInputRef = useRef<HTMLInputElement>(null)
  const [name, setName] = useState('')
  const [location, setLocation] = useState<EstablishmentLocationDraft>(emptyEstablishmentLocationDraft)
  const [directorName, setDirectorName] = useState('')
  const [directorUserId, setDirectorUserId] = useState('')
  const [phone, setPhone] = useState('')
  const [phoneSecondary, setPhoneSecondary] = useState('')
  const [email, setEmail] = useState('')
  const [motto, setMotto] = useState('')
  const [educationAuthority, setEducationAuthority] = useState('')
  const [statutoryTutelle, setStatutoryTutelle] = useState('')
  const [network, setNetwork] = useState<EstablishmentManagementNetwork | ''>('')
  const [approvalNumber, setApprovalNumber] = useState('')
  const [secopeNumber, setSecopeNumber] = useState('')
  const [educationDivision, setEducationDivision] = useState('')
  const [healthZone, setHealthZone] = useState('')
  const [sealUrl, setSealUrl] = useState<string | null>(null)
  const [sealFile, setSealFile] = useState<File | null>(null)
  const [sealError, setSealError] = useState('')
  const [directorCandidates, setDirectorCandidates] = useState<EstablishmentDirectorCandidate[]>([])
  const [statusOptions, setStatusOptions] = useState<string[]>([])
  const [directorCandidatesError, setDirectorCandidatesError] = useState('')
  const [sealPreview, setSealPreview] = useState<string | null>(null)

  useEffect(() => {
    if (!open || !establishment) return
    setName(establishment.name)
    setDirectorName(establishment.directorName ?? '')
    setDirectorUserId(establishment.directorUserId ?? '')
    setPhone(establishment.phone ?? '')
    setPhoneSecondary(establishment.phoneSecondary ?? '')
    setEmail(establishment.email ?? '')
    setMotto(establishment.motto ?? '')
    setEducationAuthority(establishment.educationAuthority ?? '')
    setStatutoryTutelle(establishment.statutoryTutelle ?? '')
    setNetwork(establishment.network ?? '')
    setApprovalNumber(establishment.approvalNumber ?? '')
    setSecopeNumber(establishment.secopeNumber ?? '')
    setEducationDivision(establishment.educationDivision ?? '')
    setHealthZone(establishment.healthZone ?? '')
    setSealUrl(establishment.sealUrl ?? null)
    setSealFile(null)
    setSealError('')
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

    if (mode === 'establishment') {
      setDirectorCandidatesError('')
      void tenancyService.establishmentDirectorCandidates(establishment.id)
        .then(setDirectorCandidates)
        .catch((error: unknown) => setDirectorCandidatesError(error instanceof Error ? error.message : 'Liste des agents indisponible.'))
      void tenancyService.establishmentProfileOptions(establishment.id)
        .then((options) => setStatusOptions(options.filter((option) => option.field === 'administrative_status' && option.isActive).map((option) => option.label)))
        .catch(() => setStatusOptions([]))
    }
  }, [open, establishment, mode])

  useEffect(() => {
    if (!sealFile) {
      setSealPreview(null)
      return
    }
    const preview = URL.createObjectURL(sealFile)
    setSealPreview(preview)
    return () => URL.revokeObjectURL(preview)
  }, [sealFile])

  const hasHealthModule = establishment?.profile?.academicModules?.includes('itm') ?? false
  const requiresNetwork = statutoryTutelle === ESTABLISHMENT_PUBLIC_CONVENTIONNE_STATUS

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!establishment || !name.trim()) return

    const input = {
      establishmentId: establishment.id,
      name: name.trim(),
      directorName: directorName.trim() || null,
      directorUserId: directorUserId || null,
      phone: phone.trim() || null,
      phoneSecondary: phoneSecondary.trim() || null,
      email: email.trim() || null,
      motto: motto.trim() || null,
      educationAuthority: educationAuthority.trim() || null,
      statutoryTutelle: statutoryTutelle.trim() || null,
      network: network || null,
      approvalNumber: approvalNumber.trim() || null,
      secopeNumber: secopeNumber.trim() || null,
      educationDivision: educationDivision.trim() || null,
      healthZone: hasHealthModule ? healthZone.trim() || null : null,
      ...toEstablishmentLocationInput(location),
    }
    const result = await exec(
      () => mode === 'organization'
        ? tenancyService.updateOrganizationEstablishment({ organizationId: establishment.organizationId, establishmentId: establishment.id, name: input.name, ...toEstablishmentLocationInput(location) })
        : tenancyService.updateEstablishmentDetails(input),
      { success: 'Les informations officielles de l’établissement ont été mises à jour.', revalidate: ['schools', 'establishments'] },
    )

    if (result) {
      await onSaved?.()
      onOpenChange(false)
    }
  }

  const chooseSeal = (file?: File) => {
    setSealError('')
    if (!file) {
      setSealFile(null)
      return
    }
    if (!['image/png', 'image/webp'].includes(file.type) && !/\.(png|webp)$/i.test(file.name)) {
      setSealFile(null)
      setSealError('Choisissez une image PNG ou WEBP.')
      return
    }
    if (file.size > MAX_SEAL_BYTES) {
      setSealFile(null)
      setSealError('Le fichier ne doit pas dépasser 2 Mo.')
      return
    }
    setSealFile(file)
  }

  const saveSeal = async () => {
    if (!establishment || !sealFile) return
    const result = await exec(
      () => tenancyService.uploadEstablishmentSeal(establishment.id, sealFile),
      { success: 'Le cachet ou la signature officielle a été enregistré.', revalidate: ['schools', 'establishments'] },
    )
    if (result) {
      setSealUrl(result.sealUrl ?? null)
      setSealFile(null)
      if (sealInputRef.current) sealInputRef.current.value = ''
      await onSaved?.()
    }
  }

  const removeSeal = async () => {
    if (!establishment) return
    const result = await exec(
      () => tenancyService.deleteEstablishmentSeal(establishment.id),
      { success: 'Le cachet et la signature ont été retirés.', revalidate: ['schools', 'establishments'] },
    )
    if (result) {
      setSealUrl(null)
      setSealFile(null)
      if (sealInputRef.current) sealInputRef.current.value = ''
      await onSaved?.()
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-5xl">
        <form onSubmit={submit} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>Modifier les informations officielles</DialogTitle>
            <DialogDescription>Ces coordonnées apparaissent dans le profil et sur les documents imprimés de l’établissement.</DialogDescription>
          </DialogHeader>

          <section className="grid gap-4 rounded-xl border p-4 sm:grid-cols-2">
            <h3 className="font-semibold sm:col-span-2">Identité et contacts</h3>
            <Field label="Nom officiel de l’établissement"><Input value={name} onChange={(event) => setName(event.target.value)} required maxLength={255} /></Field>
            {mode === 'establishment' && <>
              <Field label="Directeur / chef d’établissement">
                <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={directorUserId} onChange={(event) => {
                  const id = event.target.value
                  setDirectorUserId(id)
                  if (id) {
                    const selected = directorCandidates.find((candidate) => candidate.id === id)
                    if (selected) setDirectorName(selected.name)
                  }
                }}>
                  <option value="">Nom saisi manuellement ou personne externe</option>
                  {directorCandidates.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name}{candidate.email ? ` · ${candidate.email}` : candidate.phone ? ` · ${candidate.phone}` : ''}</option>)}
                </select>
                {directorCandidatesError && <span className="text-xs text-destructive">{directorCandidatesError}</span>}
              </Field>
              <Field label="Nom à imprimer sur les documents"><Input value={directorName} onChange={(event) => setDirectorName(event.target.value)} maxLength={255} placeholder="Nom du directeur ou préfet" /></Field>
              <Field label="Téléphone principal"><Input type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} maxLength={32} placeholder="+243…" /></Field>
              <Field label="Téléphone secondaire (secrétariat / caisse)"><Input type="tel" value={phoneSecondary} onChange={(event) => setPhoneSecondary(event.target.value)} maxLength={32} /></Field>
              <Field label="E-mail de l’établissement"><Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={255} /></Field>
              <Field label="Devise ou slogan"><Input value={motto} onChange={(event) => setMotto(event.target.value)} maxLength={255} placeholder="Discipline · Travail · Excellence" /></Field>
            </>}
          </section>

          <section className="grid min-w-0 gap-4 rounded-xl border p-4 sm:grid-cols-2">
            <h3 className="font-semibold sm:col-span-2">Localisation et tutelle</h3>
            <div className="min-w-0 sm:col-span-2"><EstablishmentLocationFields value={location} onChange={setLocation} /></div>
            {mode === 'establishment' && <>
              <Field label="Statut administratif"><select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={statutoryTutelle} onChange={(event) => {
                const value = event.target.value
                setStatutoryTutelle(value)
                if (value !== ESTABLISHMENT_PUBLIC_CONVENTIONNE_STATUS) setNetwork('')
              }}><option value="">Non renseigné</option>{Array.from(new Set([...statusOptions, ...(statutoryTutelle ? [statutoryTutelle] : [])])).map((option) => <option key={option} value={option}>{option}</option>)}</select></Field>
              {requiresNetwork && <Field label="Réseau"><select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={network} onChange={(event) => setNetwork(event.target.value as EstablishmentManagementNetwork | '')}><option value="">Choisir un réseau…</option>{ESTABLISHMENT_MANAGEMENT_NETWORKS.map((item) => <option key={item.code} value={item.code}>{item.code} · {item.label}</option>)}</select></Field>}
              <Field label="Province éducationnelle / sous-division"><Input value={educationDivision} onChange={(event) => setEducationDivision(event.target.value)} maxLength={255} placeholder="Ex. Kinshasa-Plateau / N’Sele" /></Field>
              {hasHealthModule && <Field label="Zone de santé (ITM / santé)"><Input value={healthZone} onChange={(event) => setHealthZone(event.target.value)} maxLength={255} placeholder="Nom de la zone de santé" /></Field>}
              <Field label="Autorité de tutelle"><Input value={educationAuthority} onChange={(event) => setEducationAuthority(event.target.value)} maxLength={255} placeholder="Ex. EPST, Ministère de la Santé" /></Field>
            </>}
          </section>

          {mode === 'establishment' && <section className="grid gap-4 rounded-xl border p-4 sm:grid-cols-2">
            <h3 className="font-semibold sm:col-span-2">Identification officielle et cachet</h3>
            <Field label="Arrêté / numéro d’agrément"><Input value={approvalNumber} onChange={(event) => setApprovalNumber(event.target.value)} maxLength={100} /></Field>
            <Field label="Matricule SECOPE"><Input value={secopeNumber} onChange={(event) => setSecopeNumber(event.target.value)} maxLength={100} /></Field>
            <div className="grid gap-2 sm:col-span-2">
              <Label htmlFor="establishment-official-seal">Cachet ou signature numérique (facultatif)</Label>
              <div className="flex flex-col gap-3 rounded-lg bg-muted/40 p-3 sm:flex-row sm:items-center">
                {(sealPreview || sealUrl) && <img src={sealPreview ?? sealUrl ?? undefined} alt="Aperçu du cachet ou de la signature" className="max-h-20 max-w-40 object-contain" />}
                <div className="min-w-0 flex-1">
                  <Input ref={sealInputRef} id="establishment-official-seal" type="file" accept="image/png,image/webp,.png,.webp" disabled={pending} onChange={(event) => chooseSeal(event.target.files?.[0])} />
                  <p className="mt-1 text-xs text-muted-foreground">PNG ou WEBP · 2 Mo maximum. Utilisé dans les documents imprimables.</p>
                  {sealError && <p role="alert" className="text-xs text-destructive">{sealError}</p>}
                </div>
                {sealFile && <Button type="button" size="sm" disabled={pending} onClick={() => void saveSeal()}><ImagePlus />Enregistrer</Button>}
                {sealUrl && !sealFile && <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => void removeSeal()}><Trash2 />Retirer</Button>}
              </div>
            </div>
          </section>}

          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>Fermer</Button>
            <Button type="submit" disabled={pending || !name.trim() || (mode === 'establishment' && requiresNetwork && !network)}>{pending ? 'Enregistrement…' : 'Enregistrer les informations'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="grid min-w-0 gap-2"><Label>{label}</Label>{children}</div>
}
