'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import useSWR from 'swr'
import { PageHeader, Section } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { getClassFullName, studentsService, type ParentCandidate, type StudentInput } from '@/features/students/service'
import { useAction, useSchool } from '@/lib/hooks/use-school'

const RELATIONS = { pere: 'Père', mere: 'Mère', tuteur: 'Tuteur', autre: 'Autre' } as const

function createIdempotencyKey(): string {
  const bytes = new Uint8Array(16)
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes)
  } else {
    bytes.forEach((_, index) => { bytes[index] = Math.floor(Math.random() * 256) })
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export default function NewStudentPage() {
  const router = useRouter()
  const { schoolId } = useSchool()
  const classes = useSWR(schoolId ? ['classes', schoolId] : null, () => studentsService.classes(schoolId))
  const { exec, pending } = useAction()
  const registrationKey = useRef<string | null>(null)
  const [mode, setMode] = useState<'new' | 'existing'>('new')
  const [parentSearch, setParentSearch] = useState('')
  const [debouncedParentQueries, setDebouncedParentQueries] = useState<string[]>([])
  const [selectedParent, setSelectedParent] = useState<ParentCandidate | null>(null)
  const [manualMatricule, setManualMatricule] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [form, setForm] = useState<StudentInput>({
    matricule: '', officialStateId: '', lastName: '', postName: '', firstName: '', gender: 'F', birthDate: '', birthPlace: '', address: '', classId: '',
    guardian: { fullName: '', phone: '', email: '', relation: 'mere' },
  })
  const set = (k: keyof StudentInput) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value })
  const setG = (k: keyof StudentInput['guardian']) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, guardian: { ...form.guardian, [k]: e.target.value } })
  const contactQueries = mode === 'existing'
    ? [parentSearch.trim()].filter((value) => value.length >= 2)
    : [form.guardian.phone.trim(), form.guardian.email?.trim() ?? ''].filter((value) => value.length >= 2)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedParentQueries(contactQueries), 500)
    return () => window.clearTimeout(timer)
  }, [mode, parentSearch, form.guardian.phone, form.guardian.email])

  const parentMatches = useSWR(
    schoolId && debouncedParentQueries.length > 0 ? ['parent-candidates', schoolId, ...debouncedParentQueries] : null,
    async () => {
      const results = await Promise.all(debouncedParentQueries.map((query) => studentsService.searchParentCandidates(schoolId, query)))
      return [...new Map(results.flat().map((candidate) => [candidate.id, candidate])).values()]
    },
  )

  const validate = () => {
    const e: Record<string, string> = {}
    if (!form.lastName.trim()) e.lastName = 'Le nom est obligatoire.'
    if (!form.firstName.trim()) e.firstName = 'Le prénom est obligatoire.'
    if (!form.birthDate) e.birthDate = 'La date de naissance est obligatoire.'
    else if (new Date(form.birthDate) > new Date()) e.birthDate = 'Date invalide.'
    if (!form.classId) e.classId = 'Choisissez une classe.'
    if (manualMatricule && !form.matricule?.trim()) e.matricule = 'Saisissez le matricule historique à conserver.'
    if (mode === 'existing' && !form.guardian.existingParentId && !form.guardian.existingId) e.guardian = 'Choisissez un parent existant.'
    if (mode === 'new') {
      if (!form.guardian.fullName.trim()) e.gName = 'Nom du parent obligatoire.'
      if (!/^\+?[0-9 ]{9,15}$/.test(form.guardian.phone.trim())) e.gPhone = 'Numéro de téléphone invalide.'
    }
    setErrors(e)
    return Object.keys(e).length === 0
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!validate()) return
    const payload: StudentInput = {
      ...form,
      matricule: manualMatricule ? form.matricule : undefined,
      guardian: mode === 'existing'
        ? { ...form.guardian, existingId: undefined, existingParentId: selectedParent?.id ?? form.guardian.existingParentId, fullName: '', phone: '' }
        : { ...form.guardian, existingId: undefined, existingParentId: undefined },
    }
    const idempotencyKey = registrationKey.current ?? createIdempotencyKey()
    registrationKey.current = idempotencyKey
    const created = await exec(() => studentsService.create(schoolId, payload, idempotencyKey), { success: 'Élève inscrit.', revalidate: ['students', 'classes', 'guardians', 'metrics'] })
    if (created) router.push(`/school/students/${created.id}`)
  }

  const err = (k: string) => errors[k] && <p className="text-xs text-destructive">{errors[k]}</p>

  const selectParent = (candidate: ParentCandidate) => {
    setSelectedParent(candidate)
    setParentSearch(candidate.fullName)
    setForm((current) => ({ ...current, guardian: { ...current.guardian, existingId: undefined, existingParentId: candidate.id } }))
    setErrors((current) => ({ ...current, guardian: '' }))
  }

  const parentResults = parentMatches.data ?? []
  const parentSearchError = parentMatches.error ? 'Impossible de rechercher les comptes parents. Réessayez dans un instant.' : null
  const parentResultsList = (suggestion: boolean) => (
    <div className="flex flex-col gap-2">
      {parentSearchError && <p className="text-sm text-destructive">{parentSearchError}</p>}
      {parentMatches.isLoading ? <p className="text-sm text-muted-foreground">Recherche des comptes…</p> : parentResults.map((candidate) => (
        <button
          key={candidate.id}
          type="button"
          onClick={() => { setMode('existing'); selectParent(candidate) }}
          className={`flex w-full flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-muted/50 ${selectedParent?.id === candidate.id ? 'border-primary bg-primary/5' : ''}`}
        >
          <span className="min-w-0"><span className="block truncate text-sm font-medium">{candidate.fullName}</span><span className="block truncate text-xs text-muted-foreground">{[candidate.phone, candidate.email].filter(Boolean).join(' · ')}</span></span>
          <span className="flex flex-wrap gap-1.5">
            {candidate.isCurrentSchoolStaff && <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-800">Personnel de l’école</span>}
            {candidate.hasBotangiAccount && <span className="rounded-full border border-primary/30 bg-primary/5 px-2 py-0.5 text-xs font-medium text-primary">Compte Botangi existant</span>}
            {suggestion && <span className="rounded-md bg-primary px-2 py-1 text-xs font-medium text-primary-foreground">Rattacher ce compte</span>}
          </span>
        </button>
      ))}
      {!parentMatches.isLoading && !parentSearchError && debouncedParentQueries.length > 0 && parentResults.length === 0 && <p className="text-sm text-muted-foreground">Aucun compte correspondant. Vous pouvez continuer avec un nouveau parent.</p>}
    </div>
  )

  return (
    <RequirePermission permission="students.manage">
      <PageHeader title="Inscrire un élève" description="Botangi attribue le matricule interne à la validation. Le numéro officiel d’État pourra être ajouté lorsqu’il sera délivré." />
      <form onSubmit={submit} noValidate className="flex flex-col gap-6">
        <fieldset disabled={pending} className="contents">
        <Section title="Identification scolaire">
          <div className="flex flex-col gap-4">
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" checked={manualMatricule} onChange={(event) => setManualMatricule(event.target.checked)} />
              <span>Reprise d’historique : conserver un matricule déjà attribué par l’établissement.</span>
            </label>
            {manualMatricule && (
              <div className="flex max-w-md flex-col gap-2">
                <Label htmlFor="student-matricule">Ancien matricule</Label>
                <Input id="student-matricule" required maxLength={64} value={form.matricule ?? ''} onChange={set('matricule')} aria-invalid={!!errors.matricule} />
                {err('matricule')}
              </div>
            )}
            <div className="flex max-w-md flex-col gap-2">
              <Label htmlFor="student-official-id">Numéro officiel d’État (facultatif)</Label>
              <Input id="student-official-id" maxLength={64} placeholder="TENAFEP, TENASOSP, EXETAT, ESU…" value={form.officialStateId ?? ''} onChange={set('officialStateId')} />
              <p className="text-xs text-muted-foreground">Ce numéro est distinct du matricule interne BOTANGI et peut être complété plus tard.</p>
            </div>
          </div>
        </Section>
        <Section title="Identité de l'élève">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="flex flex-col gap-2"><Label htmlFor="ln">Nom</Label><Input id="ln" value={form.lastName} onChange={set('lastName')} aria-invalid={!!errors.lastName} className="uppercase" />{err('lastName')}</div>
            <div className="flex flex-col gap-2"><Label htmlFor="pn">Post-nom</Label><Input id="pn" value={form.postName} onChange={set('postName')} className="uppercase" /></div>
            <div className="flex flex-col gap-2"><Label htmlFor="fn">Prénom</Label><Input id="fn" value={form.firstName} onChange={set('firstName')} aria-invalid={!!errors.firstName} />{err('firstName')}</div>
            <div className="flex flex-col gap-2">
              <Label>Sexe</Label>
              <RadioGroup value={form.gender} onValueChange={(v) => setForm({ ...form, gender: v as 'M' | 'F' })} className="flex h-9 items-center gap-6">
                <label className="flex items-center gap-2 text-sm"><RadioGroupItem value="F" />Féminin</label>
                <label className="flex items-center gap-2 text-sm"><RadioGroupItem value="M" />Masculin</label>
              </RadioGroup>
            </div>
            <div className="flex flex-col gap-2"><Label htmlFor="bd">Date de naissance</Label><Input id="bd" type="date" value={form.birthDate} onChange={set('birthDate')} aria-invalid={!!errors.birthDate} />{err('birthDate')}</div>
            <div className="flex flex-col gap-2"><Label htmlFor="bp">Lieu de naissance</Label><Input id="bp" value={form.birthPlace} onChange={set('birthPlace')} /></div>
            <div className="flex flex-col gap-2 sm:col-span-2"><Label htmlFor="ad">Adresse</Label><Input id="ad" value={form.address} onChange={set('address')} placeholder="Avenue, quartier, commune" /></div>
            <div className="flex flex-col gap-2">
              <Label>Classe</Label>
              <Select value={form.classId} onValueChange={(v) => setForm({ ...form, classId: v })} disabled={classes.isLoading || (classes.data?.length ?? 0) === 0}>
                <SelectTrigger className="w-full" aria-invalid={!!errors.classId}><SelectValue placeholder="Choisir…" /></SelectTrigger>
                <SelectContent>{classes.data?.map((c) => <SelectItem key={c.id} value={c.id} disabled={c.studentCount >= c.capacity}>{getClassFullName(c)} ({c.studentCount}/{c.capacity})</SelectItem>)}</SelectContent>
              </Select>
              {!classes.isLoading && !classes.error && (classes.data?.length ?? 0) === 0 && (
                <p className="text-xs text-muted-foreground">Aucune classe n’est créée pour l’année active. Un directeur doit créer l’année, vérifier sa structure, puis créer les classes dans Classes et inscriptions.</p>
              )}
              {err('classId')}
            </div>
          </div>
        </Section>
        <Section title="Parent ou tuteur" description="Un parent déjà connu de BOTANGI garde un seul compte pour tous ses enfants, même dans d'autres établissements.">
          <RadioGroup value={mode} onValueChange={(v) => { setMode(v as 'new' | 'existing'); setSelectedParent(null); setForm((current) => ({ ...current, guardian: { ...current.guardian, existingId: undefined, existingParentId: undefined } })) }} className="flex flex-wrap gap-6">
            <label className="flex items-center gap-2 text-sm"><RadioGroupItem value="new" />Nouveau parent</label>
            <label className="flex items-center gap-2 text-sm"><RadioGroupItem value="existing" />Parent existant</label>
          </RadioGroup>
          <div className="grid gap-4 sm:grid-cols-3">
            {mode === 'existing' ? (
              <div className="flex flex-col gap-3 sm:col-span-2">
                <div className="flex flex-col gap-2"><Label htmlFor="existing-parent-search">Rechercher par téléphone, nom ou e-mail</Label><Input id="existing-parent-search" autoComplete="off" value={parentSearch} onChange={(event) => { setParentSearch(event.target.value); setSelectedParent(null); setForm((current) => ({ ...current, guardian: { ...current.guardian, existingParentId: undefined } })) }} placeholder="Ex. +243…, Jean B… ou parent@email.cd" aria-invalid={!!errors.guardian} /></div>
                {debouncedParentQueries.length > 0 && parentResultsList(false)}
                {selectedParent && <p className="rounded-md border border-primary/30 bg-primary/5 p-2 text-sm">Parent choisi : <strong>{selectedParent.fullName}</strong>{selectedParent.isCurrentSchoolStaff ? ' · membre du personnel de cette école' : ''}</p>}
                {err('guardian')}
              </div>
            ) : (
              <>
                <div className="flex flex-col gap-2"><Label htmlFor="gn">Nom complet</Label><Input id="gn" value={form.guardian.fullName} onChange={setG('fullName')} aria-invalid={!!errors.gName} />{err('gName')}</div>
                <div className="flex flex-col gap-2"><Label htmlFor="gp">Téléphone</Label><Input id="gp" type="tel" value={form.guardian.phone} onChange={(event) => { setG('phone')(event); setSelectedParent(null) }} placeholder="+243 81 000 0000" aria-invalid={!!errors.gPhone} />{err('gPhone')}</div>
                <div className="flex flex-col gap-2"><Label htmlFor="ge">E-mail (facultatif)</Label><Input id="ge" type="email" value={form.guardian.email} onChange={(event) => { setG('email')(event); setSelectedParent(null) }} /></div>
                {debouncedParentQueries.length > 0 && parentResults.length > 0 && <div className="flex flex-col gap-2 sm:col-span-3"><p className="text-sm font-medium text-amber-800">Un parent ou compte Botangi correspond à ces coordonnées. Rattachez-le pour éviter un doublon :</p>{parentResultsList(true)}</div>}
              </>
            )}
            <div className="flex flex-col gap-2">
              <Label>Lien</Label>
              <Select value={form.guardian.relation} onValueChange={(v) => setForm({ ...form, guardian: { ...form.guardian, relation: v as StudentInput['guardian']['relation'] } })}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{Object.entries(RELATIONS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
        </Section>
        </fieldset>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" disabled={pending} onClick={() => router.back()}>Annuler</Button>
          <Button type="submit" disabled={pending}>{pending ? 'Inscription en cours…' : 'Valider l’inscription'}</Button>
        </div>
      </form>
    </RequirePermission>
  )
}
