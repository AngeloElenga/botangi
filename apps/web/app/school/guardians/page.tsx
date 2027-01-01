'use client'

import Link from 'next/link'
import useSWR from 'swr'
import { KeyRound, Loader2, RotateCw } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { DataTable, type Column } from '@/components/tables/data-table'
import { StatusBadge } from '@/components/common/status-badge'
import { Button } from '@/components/ui/button'
import { studentsService, type GuardianRow } from '@/features/students/service'
import { useAction, useSchool } from '@/lib/hooks/use-school'

export default function GuardiansPage() {
  const { schoolId, can } = useSchool()
  const { exec, pending } = useAction()
  const { data, error, isLoading, mutate } = useSWR(schoolId ? ['guardians', schoolId] : null, () => studentsService.guardians(schoolId))
  const activate = async (guardian: GuardianRow) => {
    if (!can('students.manage')) return
    const result = await exec(() => studentsService.activateGuardian(schoolId, guardian.id), { revalidate: ['guardians'] })
    if (!result) return

    const message = result.manualCode
      ? `${result.message} Code à remettre au parent : ${result.manualCode}`
      : result.message
    if (result.accountStatus === 'active' || result.invitationSent || result.invitationLogged || result.manualCode) {
      toast.success(message)
    } else {
      toast.error(message)
    }
    await mutate()
  }

  const columns: Column<GuardianRow>[] = [
    { id: 'name', header: 'Parent / tuteur', value: (row) => row.fullName, sortable: true, cell: (row) => <div className="flex flex-col"><span className="font-medium">{row.fullName}</span>{row.profession && <span className="text-xs text-muted-foreground">{row.profession}</span>}</div> },
    { id: 'phone', header: 'Téléphone', value: (row) => row.phone, cell: (row) => <a href={`tel:${row.phone.replace(/\s/g, '')}`} className="font-mono text-sm text-primary">{row.phone}</a> },
    { id: 'children', header: 'Enfants dans cet établissement', value: (row) => row.children.map((child) => child.name).join(', '), cell: (row) => (
      <ul className="flex flex-col gap-0.5">{row.children.map((child) => <li key={child.id}><Link href={`/school/students/${child.id}`} className="hover:text-primary hover:underline">{child.name}</Link> <span className="text-xs text-muted-foreground">({child.className})</span></li>)}</ul>
    ) },
    { id: 'account', header: 'Compte BOTANGI', value: (row) => row.accountStatus, cell: (row) => row.accountStatus === 'active' ? <StatusBadge tone="success">Activé</StatusBadge> : row.accountStatus === 'pending' ? <StatusBadge tone="warning">Invitation en attente</StatusBadge> : row.accountStatus === 'disabled' ? <StatusBadge tone="danger">Compte désactivé</StatusBadge> : <StatusBadge>Non activé</StatusBadge> },
    { id: 'actions', header: 'Accès parent', cell: (row) => row.accountStatus === 'active' || row.accountStatus === 'disabled' || !can('students.manage') ? null : (
      <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => void activate(row)}>
        {pending ? <Loader2 className="animate-spin" /> : row.accountStatus === 'pending' ? <RotateCw /> : <KeyRound />}
        {pending ? 'Envoi…' : row.accountStatus === 'pending' ? 'Renvoyer le code' : 'Activer le compte'}
      </Button>
    ) },
  ]

  return (
    <RequirePermission permission="guardians.view">
      <PageHeader title="Parents et tuteurs" description="Activez l’accès des parents par SMS. Après avoir choisi son mot de passe, le parent se connectera avec son téléphone et verra les enfants liés à ce dossier." />
      <DataTable data={data} isLoading={isLoading} error={error} onRetry={mutate} columns={columns} getRowId={(r) => r.id} exportName="parents" searchPlaceholder="Nom, téléphone…" />
    </RequirePermission>
  )
}
