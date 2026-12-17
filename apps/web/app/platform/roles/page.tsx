'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { UserPlus } from 'lucide-react'
import { PageHeader, Section } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { LoadingBlock } from '@/components/common/states'
import { StatusBadge } from '@/components/common/status-badge'
import { DataTable, type Column } from '@/components/tables/data-table'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { tenancyService, type EstablishmentSummary, type OrganizationSummary } from '@/features/tenancy/service'
import { useAction } from '@/lib/hooks/use-school'
import type { Role, User } from '@/types/domain'

const SCOPE: Record<string, string> = { platform: 'Plateforme', organization: 'Organisation', school: 'Établissement', guardian: 'Parent' }

type UserRow = User & { contextLabel: string; roleLabel: string }

const userCols: Column<UserRow>[] = [
  { id: 'name', header: 'Utilisateur', value: (r) => r.name, sortable: true, cell: (r) => <div className="flex flex-col"><span className="font-medium">{r.name}</span><span className="font-mono text-xs text-muted-foreground">{r.email}</span></div> },
  { id: 'role', header: 'Rôle', value: (r) => r.roleLabel, sortable: true, cell: (r) => r.roleLabel },
  { id: 'ctx', header: 'Contexte', value: (r) => r.contextLabel, hideOnMobile: true, cell: (r) => r.contextLabel },
  { id: 'status', header: 'Statut', value: (r) => r.status, cell: (r) => <StatusBadge tone={r.status === 'actif' ? 'success' : 'neutral'}>{r.status === 'actif' ? 'Actif' : 'Désactivé'}</StatusBadge> },
]

export default function RolesPage() {
  const roles = useSWR(['roles'], () => tenancyService.roles())
  const users = useSWR(['users', 'all'], () => tenancyService.users())
  const [inviteOpen, setInviteOpen] = useState(false)

  return (
    <RequirePermission permission="platform.users.manage">
      <PageHeader
        title="Rôles et permissions"
        description="Les rôles attribuent des permissions dans un contexte précis. Le backend vérifie ces droits à chaque requête."
        actions={<Button onClick={() => setInviteOpen(true)}><UserPlus />Créer un compte ou attribuer un rôle</Button>}
      />
      {!roles.data ? (
        <LoadingBlock />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {roles.data.map((role) => (
            <article key={role.id} className="flex flex-col gap-3 rounded-xl border bg-card p-4">
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-semibold">{role.label}</h2>
                <StatusBadge tone="primary">{SCOPE[role.scope]}</StatusBadge>
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">{role.description}</p>
              <div className="flex flex-wrap gap-1">
                {role.permissions.map((permission) => <code key={permission} className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">{permission}</code>)}
              </div>
            </article>
          ))}
        </div>
      )}
      <Section title="Comptes utilisateurs">
        <DataTable data={users.data} isLoading={users.isLoading} error={users.error} onRetry={users.mutate} columns={userCols} getRowId={(row) => row.id} exportName="utilisateurs" />
      </Section>
      <AssignRoleDialog open={inviteOpen} onOpenChange={setInviteOpen} roles={roles.data ?? []} />
    </RequirePermission>
  )
}

function AssignRoleDialog({ open, onOpenChange, roles }: { open: boolean; onOpenChange: (open: boolean) => void; roles: Role[] }) {
  const organizations = useSWR(open ? ['organizations', 'role-assignment'] : null, () => tenancyService.organizations())
  const establishments = useSWR(open ? ['establishments', 'role-assignment'] : null, () => tenancyService.establishments())
  const { exec, pending } = useAction()
  const [scope, setScope] = useState<'organization' | 'school'>('school')
  const [formError, setFormError] = useState<string | null>(null)
  const [form, setForm] = useState({ name: '', email: '', password: '', passwordConfirmation: '', roleId: '', scopeId: '' })
  const availableRoles = roles.filter((role) => role.scope === scope)
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (form.password !== form.passwordConfirmation) {
      setFormError('Les deux mots de passe ne correspondent pas.')
      return
    }
    setFormError(null)
    const contextName = scope === 'school'
      ? establishments.data?.find((item) => item.id === form.scopeId)?.name
      : organizations.data?.find((item) => item.id === form.scopeId)?.name
    if (!contextName) return
    const success = await exec(
      () => tenancyService.assignUser({ name: form.name, email: form.email, password: form.password, passwordConfirmation: form.passwordConfirmation, roleId: form.roleId, scope, scopeId: form.scopeId }),
      { success: 'Compte créé ou rôle attribué.', revalidate: ['users'] },
    )
    if (success) {
      setForm({ name: '', email: '', password: '', passwordConfirmation: '', roleId: '', scopeId: '' })
      onOpenChange(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <form onSubmit={submit} className="flex min-w-0 flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Créer un compte ou attribuer un rôle</DialogTitle>
            <DialogDescription>Pour un nouveau compte, définis un mot de passe initial d’au moins 12 caractères. Pour un compte existant, laisse les champs de mot de passe vides.</DialogDescription>
          </DialogHeader>
          <div className="grid min-w-0 gap-4 sm:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-2"><Label htmlFor="user-full-name">Nom complet</Label><Input id="user-full-name" required maxLength={255} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></div>
            <div className="flex min-w-0 flex-col gap-2"><Label htmlFor="user-email">Adresse e-mail</Label><Input id="user-email" type="email" required maxLength={255} value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></div>
          </div>
          {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
          <div className="grid min-w-0 gap-4 sm:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-2"><Label htmlFor="user-password">Mot de passe initial</Label><Input id="user-password" type="password" autoComplete="new-password" minLength={12} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} /></div>
            <div className="flex min-w-0 flex-col gap-2"><Label htmlFor="user-password-confirmation">Confirmer le mot de passe</Label><Input id="user-password-confirmation" type="password" autoComplete="new-password" minLength={12} value={form.passwordConfirmation} onChange={(event) => setForm({ ...form, passwordConfirmation: event.target.value })} /></div>
          </div>
          <div className="grid min-w-0 gap-4 sm:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-2">
              <Label>Contexte</Label>
              <Select value={scope} onValueChange={(value) => { if (value === 'organization' || value === 'school') { setScope(value); setForm({ ...form, roleId: '', scopeId: '' }) } }}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="school">Établissement</SelectItem><SelectItem value="organization">Organisation</SelectItem></SelectContent>
              </Select>
            </div>
            <div className="flex min-w-0 flex-col gap-2">
              <Label>Rôle</Label>
              <Select value={form.roleId} onValueChange={(value) => setForm({ ...form, roleId: value })}>
                <SelectTrigger className="w-full"><SelectValue placeholder="Choisir un rôle…" /></SelectTrigger>
                <SelectContent>{availableRoles.map((role) => <SelectItem key={role.id} value={role.id}>{role.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <Label>{scope === 'school' ? 'Établissement' : 'Organisation'}</Label>
            <Select value={form.scopeId} onValueChange={(value) => setForm({ ...form, scopeId: value })}>
              <SelectTrigger className="w-full"><SelectValue placeholder="Choisir…" /></SelectTrigger>
              <SelectContent>
                {scope === 'school'
                  ? establishments.data?.map((establishment: EstablishmentSummary) => <SelectItem key={establishment.id} value={establishment.id}>{establishment.name} — {establishment.organizationName}</SelectItem>)
                  : organizations.data?.map((organization: OrganizationSummary) => <SelectItem key={organization.id} value={organization.id}>{organization.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit" disabled={pending || !form.roleId || !form.scopeId}>Enregistrer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
