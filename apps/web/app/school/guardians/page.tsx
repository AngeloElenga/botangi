'use client'

import Link from 'next/link'
import useSWR from 'swr'
import { PageHeader } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { DataTable, type Column } from '@/components/tables/data-table'
import { StatusBadge } from '@/components/common/status-badge'
import { studentsService, type GuardianRow } from '@/features/students/service'
import { useSchool } from '@/lib/hooks/use-school'

const columns: Column<GuardianRow>[] = [
  { id: 'name', header: 'Parent / tuteur', value: (r) => r.fullName, sortable: true, cell: (r) => <div className="flex flex-col"><span className="font-medium">{r.fullName}</span>{r.profession && <span className="text-xs text-muted-foreground">{r.profession}</span>}</div> },
  { id: 'phone', header: 'Téléphone', value: (r) => r.phone, cell: (r) => <a href={`tel:${r.phone.replace(/\s/g, '')}`} className="font-mono text-sm text-primary">{r.phone}</a> },
  { id: 'children', header: 'Enfants dans cet établissement', value: (r) => r.children.map((c) => c.name).join(', '), cell: (r) => (
    <ul className="flex flex-col gap-0.5">{r.children.map((c) => <li key={c.id}><Link href={`/school/students/${c.id}`} className="hover:text-primary hover:underline">{c.name}</Link> <span className="text-xs text-muted-foreground">({c.className})</span></li>)}</ul>
  ) },
  { id: 'account', header: 'Compte BOTANGI', value: (r) => (r.userId ? 'oui' : 'non'), hideOnMobile: true, cell: (r) => r.userId ? <StatusBadge tone="success">Actif</StatusBadge> : <StatusBadge>Non activé</StatusBadge> },
]

export default function GuardiansPage() {
  const { schoolId } = useSchool()
  const { data, error, isLoading, mutate } = useSWR(schoolId ? ['guardians', schoolId] : null, () => studentsService.guardians(schoolId))
  return (
    <RequirePermission permission="guardians.view">
      <PageHeader title="Parents et tuteurs" description="Un parent n'a qu'un seul compte BOTANGI, même si ses enfants fréquentent plusieurs établissements." />
      <DataTable data={data} isLoading={isLoading} error={error} onRetry={mutate} columns={columns} getRowId={(r) => r.id} exportName="parents" searchPlaceholder="Nom, téléphone…" />
    </RequirePermission>
  )
}
