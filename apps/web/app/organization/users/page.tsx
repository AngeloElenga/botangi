'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import Link from 'next/link'
import { PageHeader } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { DataTable, type Column } from '@/components/tables/data-table'
import { StatusBadge } from '@/components/common/status-badge'
import { Button } from '@/components/ui/button'
import { ApiError } from '@/lib/api/client'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { tenancyService } from '@/features/tenancy/service'
import { useAuth } from '@/lib/auth/auth-context'
import { useAction } from '@/lib/hooks/use-school'
import type { User } from '@/types/domain'

type UserRow = User & { contextLabel: string; roleLabel: string }

const columns: Column<UserRow>[] = [
  { id: 'name', header: 'Utilisateur', value: (r) => r.name, sortable: true, cell: (r) => <div className="flex flex-col"><span className="font-medium">{r.name}</span><span className="font-mono text-xs text-muted-foreground">{r.email}</span></div> },
  { id: 'role', header: 'Rôle', value: (r) => r.roleLabel, sortable: true, cell: (r) => r.roleLabel },
  { id: 'ctx', header: 'Affectation', value: (r) => r.contextLabel, cell: (r) => r.contextLabel },
  { id: 'status', header: 'Statut', value: (r) => r.status, cell: (r) => <StatusBadge tone={r.status === 'actif' ? 'success' : 'neutral'}>{r.status === 'actif' ? 'Actif' : 'Désactivé'}</StatusBadge> },
]

export default function OrgUsersPage() {
  const { activeOrganization, activeSchool } = useAuth()
  const orgId = activeOrganization?.id
  const users = useSWR(orgId ? ['users', orgId] : null, () => tenancyService.users(orgId))
  const [open, setOpen] = useState(false)
  return (
    <RequirePermission permission="org.users.manage">
      <PageHeader title="Utilisateurs" description="Désignez les directeurs, préfets, comptables et secrétaires de chaque établissement." actions={<Button onClick={() => setOpen(true)}><UserPlus />Inviter</Button>} />
      {users.error instanceof ApiError && users.error.isForbidden ? (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-6 text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
          <h2 className="font-semibold">Accès limité à l’établissement</h2>
          <p className="mt-2 text-sm">Votre rôle ne permet pas de gérer les utilisateurs de toute l’organisation. Pour inviter ou consulter les agents d’un établissement, ouvrez son espace puis la page Administration.</p>
          {activeSchool && <Button className="mt-4" nativeButton={false} render={<Link href="/school/administration" />}>Ouvrir l’administration de {activeSchool.shortName}</Button>}
        </div>
      ) : (
        <DataTable data={users.data} isLoading={users.isLoading} error={users.error} columns={columns} getRowId={(r) => r.id} exportName="utilisateurs" />
      )}
      {orgId && <InviteDialog open={open} onOpenChange={setOpen} organizationId={orgId} />}
    </RequirePermission>
  )
}

function InviteDialog({ open, onOpenChange, organizationId }: { open: boolean; onOpenChange: (v: boolean) => void; organizationId: string }) {
  const roles = useSWR(['roles', organizationId], () => tenancyService.roles(organizationId))
  const schools = useSWR(['schools', organizationId], () => tenancyService.schoolsWithMetrics(organizationId))
  const { exec, pending } = useAction()
  const [form, setForm] = useState({ name: '', email: '', roleId: '', scopeId: '' })
  const role = roles.data?.find((r) => r.id === form.roleId)
  const assignable = roles.data?.filter((r) => r.scope === 'organization' || r.scope === 'school') ?? []
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!role) return
    const scope = role.scope as 'organization' | 'school'
    const scopeId = scope === 'organization' ? organizationId : form.scopeId
    if (!scopeId) return
    const result = await exec(
      () => tenancyService.inviteUser({ organizationId, name: form.name, email: form.email, roleId: role.id, scope, scopeId }),
      { revalidate: ['users'] },
    )
    if (result) {
      if (result.created && !result.invitationSent) toast.error(result.message)
      else toast.success(result.message)
      setForm({ name: '', email: '', roleId: '', scopeId: '' })
      onOpenChange(false)
    }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Inviter un utilisateur</DialogTitle>
            <DialogDescription>Le rôle détermine les permissions dans l&apos;établissement choisi.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2"><Label htmlFor="u-name">Nom complet</Label><Input id="u-name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div className="flex flex-col gap-2"><Label htmlFor="u-mail">E-mail</Label><Input id="u-mail" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
          <div className="flex flex-col gap-2">
            <Label>Rôle</Label>
            <Select value={form.roleId} onValueChange={(v) => setForm({ ...form, roleId: v })}>
              <SelectTrigger className="w-full"><SelectValue placeholder="Choisir un rôle…" /></SelectTrigger>
              <SelectContent>{assignable.map((r) => <SelectItem key={r.id} value={r.id}>{r.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          {role?.scope === 'school' && (
            <div className="flex flex-col gap-2">
              <Label>Établissement</Label>
              <Select value={form.scopeId} onValueChange={(v) => setForm({ ...form, scopeId: v })}>
                <SelectTrigger className="w-full"><SelectValue placeholder="Choisir…" /></SelectTrigger>
                <SelectContent>{schools.data?.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit" disabled={pending || !role || (role.scope === 'school' && !form.scopeId)}>Inviter</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
