'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import useSWR from 'swr'
import { PageHeader, Section } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { getClassFullName, studentsService, type StudentInput } from '@/features/students/service'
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
  const guardians = useSWR(schoolId ? ['guardians', schoolId] : null, () => studentsService.guardians(schoolId))
  const { exec, pending } = useAction()
  const registrationKey = useRef<string | null>(null)
  const [mode, setMode] = useState<'new' | 'existing'>('new')
  const [manualMatricule, setManualMatricule] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [form, setForm] = useState<StudentInput>({
    matricule: '', officialStateId: '', lastName: '', postName: '', firstName: '', gender: 'F', birthDate: '', birthPlace: '', address: '', classId: '',
    guardian: { fullName: '', phone: '', email: '', relation: 'mere' },
  })
  const set = (k: keyof StudentInput) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value })
  const setG = (k: keyof StudentInput['guardian']) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, guardian: { ...form.guardian, [k]: e.target.value } })

  const validate = () => {
    const e: Record<string, string> = {}
    if (!form.lastName.trim()) e.lastName = 'Le nom est obligatoire.'
    if (!form.firstName.trim()) e.firstName = 'Le prénom est obligatoire.'
    if (!form.birthDate) e.birthDate = 'La date de naissance est obligatoire.'
    else if (new Date(form.birthDate) > new Date()) e.birthDate = 'Date invalide.'
    if (!form.classId) e.classId = 'Choisissez une classe.'
    if (manualMatricule && !form.matricule?.trim()) e.matricule = 'Saisissez le matricule historique à conserver.'
    if (mode === 'existing' && !form.guardian.existingId) e.guardian = 'Choisissez un parent existant.'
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
      guardian: mode === 'existing' ? { ...form.guardian, fullName: '', phone: '' } : { ...form.guardian, existingId: undefined },
    }
    const idempotencyKey = registrationKey.current ?? createIdempotencyKey()
    registrationKey.current = idempotencyKey
    const created = await exec(() => studentsService.create(schoolId, payload, idempotencyKey), { success: 'Élève inscrit.', revalidate: ['students', 'classes', 'guardians', 'metrics'] })
    if (created) router.push(`/school/students/${created.id}`)
  }

  const err = (k: string) => errors[k] && <p className="text-xs text-destructive">{errors[k]}</p>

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
          <RadioGroup value={mode} onValueChange={(v) => setMode(v as 'new' | 'existing')} className="flex flex-wrap gap-6">
            <label className="flex items-center gap-2 text-sm"><RadioGroupItem value="new" />Nouveau parent</label>
            <label className="flex items-center gap-2 text-sm"><RadioGroupItem value="existing" />Parent existant</label>
          </RadioGroup>
          <div className="grid gap-4 sm:grid-cols-3">
            {mode === 'existing' ? (
              <div className="flex flex-col gap-2 sm:col-span-2">
                <Label>Parent</Label>
                <Select value={form.guardian.existingId ?? ''} onValueChange={(v) => setForm({ ...form, guardian: { ...form.guardian, existingId: v } })}>
                  <SelectTrigger className="w-full" aria-invalid={!!errors.guardian}><SelectValue placeholder="Rechercher…" /></SelectTrigger>
                  <SelectContent>{guardians.data?.map((g) => <SelectItem key={g.id} value={g.id}>{g.fullName} — {g.phone}</SelectItem>)}</SelectContent>
                </Select>
                {err('guardian')}
              </div>
            ) : (
              <>
                <div className="flex flex-col gap-2"><Label htmlFor="gn">Nom complet</Label><Input id="gn" value={form.guardian.fullName} onChange={setG('fullName')} aria-invalid={!!errors.gName} />{err('gName')}</div>
                <div className="flex flex-col gap-2"><Label htmlFor="gp">Téléphone</Label><Input id="gp" type="tel" value={form.guardian.phone} onChange={setG('phone')} placeholder="+243 81 000 0000" aria-invalid={!!errors.gPhone} />{err('gPhone')}</div>
                <div className="flex flex-col gap-2"><Label htmlFor="ge">E-mail (facultatif)</Label><Input id="ge" type="email" value={form.guardian.email} onChange={setG('email')} /></div>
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
