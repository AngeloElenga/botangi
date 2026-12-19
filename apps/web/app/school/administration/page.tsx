'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { MailPlus, UserPlus } from 'lucide-react'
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
  const { exec, pending: sendingAgain } = useAction()
  const key = school ? ['school-users', schoolId] : null
  const { data, error, isLoading, mutate } = useSWR(key, () => tenancyService.establishmentUsers(schoolId))
  const rows = Array.isArray(data)
    ? data.filter((user) => user.memberships.some((membership) => membership.scopeId === schoolId))
    : []
  type Row = (typeof rows)[number]
  const columns: Column<Row>[] = [
    { id: 'name', header: 'Utilisateur', value: (row) => row.name, sortable: true, cell: (row) => <div className="flex flex-col"><span className="font-medium">{row.name}</span><span className="text-xs text-muted-foreground">{row.email ?? row.phone ?? '—'}</span></div> },
    { id: 'role', header: 'Rôle', value: (row) => row.roleLabel, sortable: true, cell: (row) => <StatusBadge tone="primary">{row.roleLabel}</StatusBadge> },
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
        title="Administration de l’établissement"
        description="Consultez les comptes affectés à cet établissement, suivez leur première connexion et renvoyez leur invitation."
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
  const [form, setForm] = useState({ name: '', email: '', phone: '', roleId: '' })
  const selectedRole = roles.data?.find((role) => role.id === form.roleId)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!selectedRole) return
    if (!form.email.trim() && !form.phone.trim()) {
      toast.error('Renseignez un e-mail ou un numéro de téléphone.')
      return
    }

    const result = await exec(
      () => tenancyService.inviteEstablishmentUser({ establishmentId, ...form }),
      { revalidate: ['school-users'] },
    )

    if (!result) return
    const message = result.manualCode ? `${result.message} Code à remettre : ${result.manualCode}` : result.message
    if (result.created && !result.invitationSent && !result.invitationLogged && !result.manualCode) toast.error(message)
    else toast.success(message)
    setForm({ name: '', email: '', phone: '', roleId: '' })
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
