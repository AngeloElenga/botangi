'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { StatusBadge } from '@/components/common/status-badge'
import { DataTable, type Column } from '@/components/tables/data-table'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { tenancyService } from '@/features/tenancy/service'
import { useAction } from '@/lib/hooks/use-school'
import { useSchool } from '@/lib/hooks/use-school'
import type { User } from '@/types/domain'

export default function AdministrationPage() {
  const { schoolId, school } = useSchool()
  const [inviting, setInviting] = useState(false)
  const key = school ? ['school-users', schoolId] : null
  const { data, error, isLoading, mutate } = useSWR(key, () => tenancyService.establishmentUsers(schoolId))
  const rows = Array.isArray(data)
    ? data.filter((user) => user.memberships.some((membership) => membership.scopeId === schoolId))
    : []
  type Row = (typeof rows)[number]
  const columns: Column<Row>[] = [
    { id: 'name', header: 'Utilisateur', value: (row) => row.name, sortable: true, cell: (row) => <div className="flex flex-col"><span className="font-medium">{row.name}</span><span className="text-xs text-muted-foreground">{row.email}</span></div> },
    { id: 'role', header: 'Rôle', value: (row) => row.roleLabel, sortable: true, cell: (row) => <StatusBadge tone="primary">{row.roleLabel}</StatusBadge> },
  ]

  return (
    <RequirePermission permission="settings.manage">
      <PageHeader
        title="Administration de l’établissement"
        description="Consultez les comptes affectés à cet établissement et invitez vos agents."
        actions={<Button onClick={() => setInviting(true)}><UserPlus />Inviter un agent</Button>}
      />
      <DataTable data={data === undefined ? undefined : rows} isLoading={isLoading} error={error} onRetry={mutate} columns={columns} getRowId={(row) => row.id} exportName="utilisateurs-etablissement" />
      {school && <InviteEstablishmentUserDialog open={inviting} onOpenChange={setInviting} establishmentId={schoolId} onInvited={mutate} />}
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
  const { exec, pending } = useAction()
  const [form, setForm] = useState({ name: '', email: '', roleId: '' })
  const selectedRole = roles.data?.find((role) => role.id === form.roleId)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!selectedRole) return

    const result = await exec(
      () => tenancyService.inviteEstablishmentUser({ establishmentId, ...form }),
      { revalidate: ['school-users'] },
    )

    if (!result) return
    if (result.created && !result.invitationSent) toast.error(result.message)
    else toast.success(result.message)
    setForm({ name: '', email: '', roleId: '' })
    onOpenChange(false)
    await onInvited()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Inviter un agent</DialogTitle>
            <DialogDescription>Le compte sera limité à cet établissement. Un lien sécurisé sera envoyé aux nouveaux utilisateurs.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor="establishment-user-name">Nom complet</Label>
            <Input id="establishment-user-name" required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="establishment-user-email">Adresse e-mail</Label>
            <Input id="establishment-user-email" type="email" required value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
          </div>
          <div className="flex flex-col gap-2">
            <Label>Rôle dans cet établissement</Label>
            <Select value={form.roleId} onValueChange={(value) => setForm({ ...form, roleId: value })}>
              <SelectTrigger className="w-full"><SelectValue placeholder="Choisir un rôle…" /></SelectTrigger>
              <SelectContent>{roles.data?.filter((role) => role.scope === 'school').map((role) => <SelectItem key={role.id} value={role.id}>{role.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit" disabled={pending || !selectedRole}>{pending ? 'Envoi…' : 'Inviter'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
