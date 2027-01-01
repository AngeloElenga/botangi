'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { FileSpreadsheet, Plus, Settings2 } from 'lucide-react'
import { PageHeader } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { Status } from '@/components/common/status-badge'
import { DataTable, type Column } from '@/components/tables/data-table'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ExcelImportDialog } from '@/components/import/excel-import-dialog'
import { staffService, type StaffInput, type StaffRow } from '@/features/staff/service'
import { useAction, useSchool } from '@/lib/hooks/use-school'
import type { StaffCategory, StaffFunction, StaffMember } from '@/types/domain'

const CATEGORY_LABELS: Record<StaffCategory, string> = {
  enseignant: 'Enseignant',
  autorite: 'Autorité scolaire',
  administratif: 'Administratif',
  appui: 'Technique et appui',
}

export default function StaffPage() {
  const { schoolId, can } = useSchool()
  const staff = useSWR(schoolId ? ['staff', schoolId] : null, () => staffService.list(schoolId))
  const functions = useSWR(schoolId ? ['staff-functions', schoolId] : null, () => staffService.functions(schoolId))
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<StaffRow | null>(null)
  const [managingFunctions, setManagingFunctions] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const canManage = can('staff.manage')

  const columns: Column<StaffRow>[] = [
    { id: 'matricule', header: 'Matricule', value: (row) => row.matricule, sortable: true, cell: (row) => <span className="font-mono text-xs">{row.matricule}</span> },
    { id: 'name', header: 'Nom', value: (row) => `${row.lastName} ${row.firstName}`, sortable: true, cell: (row) => <div className="flex flex-col"><span className="font-medium">{row.lastName} {row.firstName}</span><span className="text-xs text-muted-foreground">{row.gender === 'F' ? 'Féminin' : 'Masculin'}</span></div> },
    { id: 'function', header: 'Fonction', value: (row) => row.functionLabel, sortable: true, cell: (row) => <div className="flex flex-col"><span>{row.functionLabel}</span><span className="text-xs text-muted-foreground">{CATEGORY_LABELS[row.category]}</span></div> },
    { id: 'contact', header: 'Contact', value: (row) => row.phone, hideOnMobile: true, cell: (row) => <div className="flex flex-col"><span className="font-mono text-sm">{row.phone}</span>{row.email && <span className="text-xs text-muted-foreground">{row.email}</span>}</div> },
    { id: 'schedule', header: 'Horaire', value: (row) => row.scheduledStart, hideOnMobile: true, cell: (row) => <span className="font-mono text-sm">{row.scheduledStart}–{row.scheduledEnd}</span> },
    { id: 'hired', header: 'Engagé le', value: (row) => row.hiredAt, hideOnMobile: true, cell: (row) => row.hiredAt },
    { id: 'status', header: 'Statut', value: (row) => row.status, cell: (row) => <Status value={row.status} /> },
    ...(canManage ? [{ id: 'actions', header: '', cell: (row: StaffRow) => <Button size="sm" variant="outline" onClick={() => setEditing(row)}>Modifier</Button> }] : []),
  ]

  return (
    <RequirePermission permission="staff.view">
      <PageHeader
        title="Personnel de l’établissement"
        description="Gérez les dossiers et les fonctions des agents. Les accès de connexion se gèrent séparément dans Administration."
        actions={canManage && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setManagingFunctions(true)}><Settings2 />Fonctions</Button>
            <Button variant="outline" onClick={() => setImportOpen(true)}><FileSpreadsheet />Importer Excel</Button>
            <Button onClick={() => setCreating(true)} disabled={!functions.data?.some((item) => item.isActive !== false)}><Plus />Ajouter un agent</Button>
          </div>
        )}
      />
      {canManage && functions.error && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm">
          <p>Impossible de charger les fonctions du personnel. Réessayez avant d’ajouter ou modifier un agent.</p>
          <Button variant="outline" size="sm" disabled={functions.isValidating} onClick={() => void functions.mutate()}>
            {functions.isValidating ? 'Chargement…' : 'Réessayer'}
          </Button>
        </div>
      )}
      {canManage && functions.data?.length === 0 && (
        <div className="mb-4 rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
          Ajoutez d’abord les fonctions propres à votre établissement, par exemple enseignant, préfet, comptable ou secrétaire.
        </div>
      )}
      <DataTable
        data={staff.data}
        isLoading={staff.isLoading}
        error={staff.error}
        onRetry={staff.mutate}
        columns={columns}
        getRowId={(row) => row.id}
        exportName="personnel"
        printable
        searchPlaceholder="Nom, matricule, fonction…"
        emptyDescription="Les dossiers du personnel de cet établissement apparaîtront ici."
      />
      {canManage && (
        <ExcelImportDialog
          schoolId={schoolId}
          kind="staff"
          open={importOpen}
          onOpenChange={setImportOpen}
          onImported={() => { void staff.mutate() }}
        />
      )}
      {creating && (
        <StaffFormDialog
          schoolId={schoolId}
          functions={functions.data ?? []}
          onClose={() => setCreating(false)}
          onSaved={async () => { await staff.mutate() }}
        />
      )}
      {editing && (
        <StaffFormDialog
          key={editing.id}
          schoolId={schoolId}
          functions={functions.data ?? []}
          staff={editing}
          onClose={() => setEditing(null)}
          onSaved={async () => { await staff.mutate() }}
        />
      )}
      {managingFunctions && (
        <StaffFunctionsDialog
          schoolId={schoolId}
          functions={functions.data ?? []}
          hasLoadError={Boolean(functions.error)}
          isReloading={functions.isValidating}
          onRetry={() => void functions.mutate()}
          onClose={() => setManagingFunctions(false)}
          onChanged={async () => { await functions.mutate() }}
        />
      )}
    </RequirePermission>
  )
}

function StaffFormDialog({
  schoolId,
  functions,
  staff,
  onClose,
  onSaved,
}: {
  schoolId: string
  functions: StaffFunction[]
  staff?: StaffRow
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const { exec, pending } = useAction()
  const [form, setForm] = useState<StaffInput>(() => staff ? {
    matricule: staff.matricule,
    functionId: staff.functionId,
    lastName: staff.lastName,
    firstName: staff.firstName,
    gender: staff.gender,
    phone: staff.phone,
    email: staff.email ?? '',
    status: staff.status,
    scheduledStart: staff.scheduledStart,
    scheduledEnd: staff.scheduledEnd,
    hiredAt: staff.hiredAt,
  } : {
    functionId: functions.find((item) => item.isActive !== false)?.id ?? '',
    lastName: '',
    firstName: '',
    gender: 'F',
    phone: '',
    email: '',
    status: 'actif',
    scheduledStart: '07:30',
    scheduledEnd: '15:30',
    hiredAt: '',
  })
  const [error, setError] = useState('')
  const [idempotencyKey] = useState(createIdempotencyKey)
  const activeFunctions = functions.filter((item) => item.isActive !== false || item.id === staff?.functionId)

  const update = <K extends keyof StaffInput>(key: K, value: StaffInput[K]) => setForm((current) => ({ ...current, [key]: value }))

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    if (!form.functionId || !form.lastName.trim() || !form.firstName.trim() || !form.phone.trim() || !form.hiredAt) {
      setError('Complétez les champs obligatoires avant d’enregistrer.')
      return
    }

    const result = await exec(
      () => staff
        ? staffService.update(schoolId, staff.id, form)
        : staffService.create(schoolId, form, idempotencyKey),
      { success: staff ? 'Dossier du personnel mis à jour.' : 'Agent ajouté à l’établissement.' },
    )
    if (result) {
      await onSaved()
      onClose()
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) onClose() }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{staff ? 'Modifier le dossier du personnel' : 'Ajouter un agent'}</DialogTitle>
            <DialogDescription>
              {staff ? `Matricule Botangi : ${staff.matricule}. Il reste attaché à ce dossier.` : 'Botangi attribuera un matricule interne au moment de l’enregistrement. Vous pouvez saisir un ancien matricule lors d’une reprise d’historique.'}
            </DialogDescription>
          </DialogHeader>
          <fieldset disabled={pending} className="grid min-w-0 gap-3 sm:grid-cols-2">
            {!staff && <div className="flex flex-col gap-2 sm:col-span-2"><Label htmlFor="staff-matricule">Ancien matricule (facultatif)</Label><Input id="staff-matricule" maxLength={64} value={form.matricule ?? ''} onChange={(event) => update('matricule', event.target.value)} /></div>}
            <div className="flex flex-col gap-2"><Label htmlFor="staff-last-name">Nom</Label><Input id="staff-last-name" required maxLength={120} value={form.lastName} onChange={(event) => update('lastName', event.target.value)} /></div>
            <div className="flex flex-col gap-2"><Label htmlFor="staff-first-name">Prénom</Label><Input id="staff-first-name" required maxLength={120} value={form.firstName} onChange={(event) => update('firstName', event.target.value)} /></div>
            <div className="flex flex-col gap-2"><Label htmlFor="staff-gender">Sexe</Label>
              <Select value={form.gender} onValueChange={(value) => update('gender', value as 'M' | 'F')}><SelectTrigger id="staff-gender" className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="F">Féminin</SelectItem><SelectItem value="M">Masculin</SelectItem></SelectContent></Select>
            </div>
            <div className="flex flex-col gap-2"><Label htmlFor="staff-function">Fonction</Label>
              <Select value={form.functionId} onValueChange={(value) => update('functionId', value ?? '')}><SelectTrigger id="staff-function" className="w-full"><SelectValue placeholder="Choisir une fonction" /></SelectTrigger><SelectContent>{activeFunctions.map((item) => <SelectItem key={item.id} value={item.id}>{item.label}</SelectItem>)}</SelectContent></Select>
            </div>
            <div className="flex flex-col gap-2"><Label htmlFor="staff-phone">Téléphone</Label><Input id="staff-phone" required type="tel" maxLength={32} placeholder="+243…" value={form.phone} onChange={(event) => update('phone', event.target.value)} /></div>
            <div className="flex flex-col gap-2"><Label htmlFor="staff-email">Adresse e-mail (facultative)</Label><Input id="staff-email" type="email" maxLength={255} value={form.email} onChange={(event) => update('email', event.target.value)} /></div>
            <div className="flex flex-col gap-2"><Label htmlFor="staff-status">Statut professionnel</Label>
              <Select value={form.status} onValueChange={(value) => update('status', value as StaffMember['status'])}><SelectTrigger id="staff-status" className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="actif">Actif</SelectItem><SelectItem value="suspendu">Suspendu</SelectItem><SelectItem value="conge">En congé</SelectItem><SelectItem value="parti">Parti</SelectItem></SelectContent></Select>
            </div>
            <div className="flex flex-col gap-2"><Label htmlFor="staff-hired-at">Date d’engagement</Label><Input id="staff-hired-at" required type="date" value={form.hiredAt} onChange={(event) => update('hiredAt', event.target.value)} /></div>
            <div className="flex flex-col gap-2"><Label htmlFor="staff-start">Début de service habituel</Label><Input id="staff-start" required type="time" value={form.scheduledStart} onChange={(event) => update('scheduledStart', event.target.value)} /></div>
            <div className="flex flex-col gap-2"><Label htmlFor="staff-end">Fin de service habituelle</Label><Input id="staff-end" required type="time" value={form.scheduledEnd} onChange={(event) => update('scheduledEnd', event.target.value)} /></div>
          </fieldset>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={onClose}>Annuler</Button>
            <Button type="submit" disabled={pending || activeFunctions.length === 0}>{pending ? 'Enregistrement…' : 'Enregistrer'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function StaffFunctionsDialog({
  schoolId,
  functions,
  hasLoadError,
  isReloading,
  onRetry,
  onClose,
  onChanged,
}: {
  schoolId: string
  functions: StaffFunction[]
  hasLoadError: boolean
  isReloading: boolean
  onRetry: () => void
  onClose: () => void
  onChanged: () => Promise<void>
}) {
  const { exec, pending } = useAction()
  const [label, setLabel] = useState('')
  const [category, setCategory] = useState<StaffCategory>('enseignant')
  const [error, setError] = useState('')

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    if (!label.trim()) {
      setError('Indiquez le nom de la fonction.')
      return
    }
    const result = await exec(() => staffService.createFunction(schoolId, label, category), { success: 'Fonction ajoutée.' })
    if (result) {
      setLabel('')
      await onChanged()
    }
  }

  const toggle = async (item: StaffFunction) => {
    const result = await exec(() => staffService.setFunctionActive(schoolId, item.id, item.isActive === false), { success: item.isActive === false ? 'Fonction réactivée.' : 'Fonction désactivée.' })
    if (result) await onChanged()
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) onClose() }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>Fonctions du personnel</DialogTitle><DialogDescription>Ajoutez les intitulés utilisés par votre établissement. Une fonction désactivée reste visible dans l’historique.</DialogDescription></DialogHeader>
        <form onSubmit={submit} className="grid gap-3 rounded-lg border p-3 sm:grid-cols-2">
          <fieldset disabled={pending} className="grid gap-3 sm:col-span-2 sm:grid-cols-2">
            <div className="flex flex-col gap-2"><Label htmlFor="function-label">Intitulé</Label><Input id="function-label" required maxLength={120} value={label} onChange={(event) => setLabel(event.target.value)} placeholder="Ex. Préfet des études" /></div>
            <div className="flex flex-col gap-2"><Label htmlFor="function-category">Catégorie</Label>
              <Select value={category} onValueChange={(value) => setCategory(value as StaffCategory)}><SelectTrigger id="function-category" className="w-full"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(CATEGORY_LABELS).map(([value, title]) => <SelectItem key={value} value={value}>{title}</SelectItem>)}</SelectContent></Select>
            </div>
            <div className="sm:col-span-2 sm:flex sm:justify-end"><Button type="submit" disabled={pending || !label.trim()}><Plus />Ajouter la fonction</Button></div>
          </fieldset>
          {error && <p role="alert" className="text-sm text-destructive sm:col-span-2">{error}</p>}
        </form>
        {hasLoadError && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">
            <p>Impossible de charger les fonctions de cet établissement.</p>
            <Button type="button" variant="outline" size="sm" disabled={isReloading} onClick={onRetry}>
              {isReloading ? 'Chargement…' : 'Réessayer'}
            </Button>
          </div>
        )}
        <div className="flex flex-col gap-2">
          {!hasLoadError && functions.length === 0 && <p className="text-sm text-muted-foreground">Aucune fonction configurée pour cet établissement.</p>}
          {functions.map((item) => (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
              <div className="min-w-0"><p className="font-medium">{item.label}</p><p className="text-xs text-muted-foreground">{CATEGORY_LABELS[item.category]}</p></div>
              <div className="flex items-center gap-2"><Status value={item.isActive === false ? 'desactive' : 'actif'} /><Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => void toggle(item)}>{item.isActive === false ? 'Réactiver' : 'Désactiver'}</Button></div>
            </div>
          ))}
        </div>
        <DialogFooter><Button type="button" variant="outline" disabled={pending} onClick={onClose}>Fermer</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function createIdempotencyKey(): string {
  const bytes = new Uint8Array(16)
  globalThis.crypto.getRandomValues(bytes)
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}
