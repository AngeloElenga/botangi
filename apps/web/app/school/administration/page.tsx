'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { MailPlus, Pencil, ShieldCheck, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader, Section } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { StatusBadge } from '@/components/common/status-badge'
import { LoadingBlock } from '@/components/common/states'
import { DataTable, type Column } from '@/components/tables/data-table'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { tenancyService } from '@/features/tenancy/service'
import { useAction } from '@/lib/hooks/use-school'
import { useSchool } from '@/lib/hooks/use-school'
import type { Role, User } from '@/types/domain'

export default function AdministrationPage() {
  const { schoolId, school } = useSchool()
  const [inviting, setInviting] = useState(false)
  const [editing, setEditing] = useState<User | null>(null)
  const { exec, pending: sendingAgain } = useAction()
  const key = school ? ['school-users', schoolId] : null
  const { data, error, isLoading, mutate } = useSWR(key, () => tenancyService.establishmentUsers(schoolId))
  const roles = useSWR(school ? ['establishment-roles', schoolId] : null, () => tenancyService.establishmentRoles(schoolId))
  const teachers = useSWR(school ? ['establishment-teacher-candidates', schoolId] : null, () => tenancyService.establishmentTeacherCandidates(schoolId))
  const rows = Array.isArray(data)
    ? data.filter((user) => user.memberships.some((membership) => membership.scopeId === schoolId))
    : []
  type Row = (typeof rows)[number]
  const columns: Column<Row>[] = [
    { id: 'name', header: 'Utilisateur', value: (row) => row.name, sortable: true, cell: (row) => <div className="flex flex-col"><span className="font-medium">{row.name}</span><span className="text-xs text-muted-foreground">{row.email ?? row.phone ?? '—'}</span></div> },
    { id: 'role', header: 'Rôle', value: (row) => row.roleLabel, sortable: true, cell: (row) => <div className="flex flex-wrap items-center gap-2"><StatusBadge tone="primary">{row.roleLabel}</StatusBadge><Button type="button" size="sm" variant="outline" disabled={sendingAgain} onClick={() => setEditing(row)}><Pencil />Modifier</Button></div> },
    { id: 'invitation', header: 'Première connexion', value: (row) => row.invitationPending ? 'En attente' : 'Terminée', cell: (row) => row.invitationPending ? <StatusBadge tone="warning">En attente</StatusBadge> : <StatusBadge tone="success">Terminée</StatusBadge> },
    { id: 'actions', header: '', cell: (row) => row.invitationPending ? (
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={sendingAgain}
        onClick={async () => {
          const result = await exec(
            () => tenancyService.resendEstablishmentInvitation({ establishmentId: schoolId, userId: row.id }),
            { revalidate: ['school-users'] },
          )
          if (result) {
            const message = result.manualCode ? `${result.message} Code à remettre : ${result.manualCode}` : result.message
            if (!result.invitationSent && !result.invitationLogged && !result.manualCode) toast.error(message)
            else toast.success(message)
          }
        }}
      >
        <MailPlus />{sendingAgain ? 'Renvoi…' : 'Renvoyer l’invitation'}
      </Button>
    ) : <span className="text-xs text-muted-foreground">—</span> },
  ]

  return (
    <RequirePermission permission="settings.manage">
      <PageHeader
        title="Personnel et rôles"
        description="Le responsable de l’établissement invite ses agents et leur attribue des droits limités à cette école. Les administrateurs BOTANGI gardent leur espace plateforme séparé."
        actions={<Button onClick={() => setInviting(true)}><UserPlus />Inviter un agent</Button>}
      />
      <Section title="Rôles disponibles" className="mb-6">
        {!roles.data ? <LoadingBlock rows={2} /> : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {roles.data.filter((role) => role.scope === 'school').map((role) => <RoleCard key={role.id} role={role} />)}
          </div>
        )}
      </Section>
      <Section title="Comptes de cet établissement" className="mb-6">
      <DataTable data={data === undefined ? undefined : rows} isLoading={isLoading} error={error} onRetry={mutate} columns={columns} getRowId={(row) => row.id} exportName="utilisateurs-etablissement" />
      </Section>
      {school && <InviteEstablishmentUserDialog open={inviting} onOpenChange={setInviting} establishmentId={schoolId} onInvited={mutate} />}
      {school && editing && <EditEstablishmentRoleDialog key={editing.id} open={editing !== null} onOpenChange={(open) => !open && setEditing(null)} user={editing} establishmentId={schoolId} roles={roles.data ?? []} teachers={teachers.data ?? []} onUpdated={async () => { await mutate(); setEditing(null) }} />}
    </RequirePermission>
  )
}

function InviteEstablishmentUserDialog({
  open,
  onOpenChange,
  establishmentId,
  onInvited,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  establishmentId: string
  onInvited: () => Promise<User[] | undefined>
}) {
  const roles = useSWR(open ? ['establishment-roles', establishmentId] : null, () => tenancyService.establishmentRoles(establishmentId))
  const teachers = useSWR(open ? ['establishment-teacher-candidates', establishmentId] : null, () => tenancyService.establishmentTeacherCandidates(establishmentId))
  const { exec, pending } = useAction()
  const [form, setForm] = useState({ name: '', email: '', phone: '', roleId: '', staffMemberId: '' })
  const selectedRole = roles.data?.find((role) => role.id === form.roleId)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!selectedRole) return
    if (!form.email.trim() && !form.phone.trim()) {
      toast.error('Renseignez un e-mail ou un numéro de téléphone.')
      return
    }

    const result = await exec(
      () => tenancyService.inviteEstablishmentUser({ establishmentId, ...form, staffMemberId: form.staffMemberId || undefined }),
      { revalidate: ['school-users'] },
    )

    if (!result) return
    const message = result.manualCode ? `${result.message} Code à remettre : ${result.manualCode}` : result.message
    if (result.created && !result.invitationSent && !result.invitationLogged && !result.manualCode) toast.error(message)
    else toast.success(message)
    setForm({ name: '', email: '', phone: '', roleId: '', staffMemberId: '' })
    onOpenChange(false)
    await onInvited()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Inviter un agent</DialogTitle>
            <DialogDescription>Le compte sera limité à cet établissement. Choisissez l’e-mail ou le téléphone de l’agent. Sans e-mail, Botangi envoie un code SMS.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor="establishment-user-name">Nom complet</Label>
            <Input id="establishment-user-name" required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="establishment-user-email">Adresse e-mail (facultative)</Label>
            <Input id="establishment-user-email" type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value, phone: '' })} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="establishment-user-phone">Téléphone (si pas d’e-mail)</Label>
            <Input id="establishment-user-phone" type="tel" autoComplete="tel" placeholder="+243812345678" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value, email: '' })} />
          </div>
          <div className="flex flex-col gap-2">
            <Label>Rôle dans cet établissement</Label>
            <Select value={form.roleId} onValueChange={(value) => setForm({ ...form, roleId: value, staffMemberId: '' })}>
              <SelectTrigger className="w-full"><SelectValue placeholder="Choisir un rôle…" /></SelectTrigger>
              <SelectContent>{roles.data?.filter((role) => role.scope === 'school').map((role) => <SelectItem key={role.id} value={role.id}>{role.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          {selectedRole && <RoleAccessSummary role={selectedRole} />}
          {selectedRole?.code === 'establishment.teacher' && (
            <div className="flex flex-col gap-2">
              <Label>Dossier de l’enseignant</Label>
              <Select value={form.staffMemberId} onValueChange={(value) => setForm({ ...form, staffMemberId: value })}>
                <SelectTrigger className="w-full"><SelectValue placeholder="Associer le dossier du personnel…" /></SelectTrigger>
                <SelectContent>{teachers.data?.map((teacher) => <SelectItem key={teacher.id} value={teacher.id}>{teacher.name} · {teacher.function}</SelectItem>)}</SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">Les notes et présences seront limitées aux classes et cours affectés à ce dossier.</p>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit" disabled={pending || !selectedRole || (selectedRole.code === 'establishment.teacher' && !form.staffMemberId)}>{pending ? 'Envoi…' : 'Inviter'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

const ROLE_AREAS = [
  { label: 'Finances et caisse', prefixes: ['finance.', 'expenses.', 'cash.'] },
  { label: 'Notes et évaluations', prefixes: ['pedagogy.'] },
  { label: 'Gestion des accès', prefixes: ['settings.manage'] },
]

function RoleAccessSummary({ role }: { role: Role }) {
  const permissions = role.permissionDetails?.length
    ? role.permissionDetails
    : role.permissions.map((code) => ({ code, label: code, description: null }))
  const excludedAreas = ROLE_AREAS.filter((area) => !role.permissions.some((permission) => area.prefixes.some((prefix) => permission.startsWith(prefix))))

  return (
    <div className="rounded-lg border bg-muted/30 p-3 text-sm">
      <p className="font-medium">Ce rôle autorise</p>
      <ul className="mt-2 grid gap-1 text-muted-foreground sm:grid-cols-2">
        {permissions.map((permission) => <li key={permission.code}>• {permission.label}</li>)}
      </ul>
      {excludedAreas.length > 0 && <p className="mt-3 text-xs text-muted-foreground">Accès non inclus : {excludedAreas.map((area) => area.label).join(' · ')}.</p>}
    </div>
  )
}

function RoleCard({ role }: { role: Role }) {
  return (
    <article className="rounded-xl border bg-card p-4">
      <div className="mb-2 flex items-start gap-2"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" /><h3 className="font-semibold">{role.label}</h3></div>
      <p className="mb-3 text-sm text-muted-foreground">{role.description}</p>
      <RoleAccessSummary role={role} />
    </article>
  )
}

function EditEstablishmentRoleDialog({
  open,
  onOpenChange,
  user,
  establishmentId,
  roles,
  teachers,
  onUpdated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  user: User
  establishmentId: string
  roles: Role[]
  teachers: { id: string; name: string; function: string }[]
  onUpdated: () => Promise<void>
}) {
  const membership = user.memberships.find((item) => item.scope === 'school' && item.scopeId === establishmentId)
  const [roleId, setRoleId] = useState(membership?.roleId ?? '')
  const [staffMemberId, setStaffMemberId] = useState(membership?.staffMemberId ?? '')
  const selectedRole = roles.find((role) => role.id === roleId)
  const { exec, pending } = useAction()

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!selectedRole) return
    const result = await exec(
      () => tenancyService.updateEstablishmentUserRole({ establishmentId, userId: user.id, roleId, staffMemberId: selectedRole.code === 'establishment.teacher' ? staffMemberId : undefined }),
      { revalidate: ['school-users'] },
    )
    if (result) {
      toast.success(result.message)
      await onUpdated()
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Modifier le rôle de {user.name}</DialogTitle>
            <DialogDescription>Les droits ne s’appliquent qu’à cet établissement. L’agent devra actualiser sa session pour voir le nouveau menu.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label>Rôle</Label>
            <Select value={roleId} onValueChange={(value) => { setRoleId(value); if (roles.find((role) => role.id === value)?.code !== 'establishment.teacher') setStaffMemberId('') }}>
              <SelectTrigger className="w-full"><SelectValue placeholder="Choisir un rôle…" /></SelectTrigger>
              <SelectContent>{roles.filter((role) => role.scope === 'school').map((role) => <SelectItem key={role.id} value={role.id}>{role.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          {selectedRole && <RoleAccessSummary role={selectedRole} />}
          {selectedRole?.code === 'establishment.teacher' && (
            <div className="flex flex-col gap-2">
              <Label>Dossier de l’enseignant</Label>
              <Select value={staffMemberId} onValueChange={setStaffMemberId}>
                <SelectTrigger className="w-full"><SelectValue placeholder="Choisir un enseignant…" /></SelectTrigger>
                <SelectContent>{teachers.map((teacher) => <SelectItem key={teacher.id} value={teacher.id}>{teacher.name} · {teacher.function}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit" disabled={pending || !selectedRole || (selectedRole.code === 'establishment.teacher' && !staffMemberId)}>{pending ? 'Enregistrement…' : 'Enregistrer le rôle'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
