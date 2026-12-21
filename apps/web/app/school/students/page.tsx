'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import useSWR from 'swr'
import { UserPlus } from 'lucide-react'
import { PageHeader } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { DataTable, type Column } from '@/components/tables/data-table'
import { Status } from '@/components/common/status-badge'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { getClassFullName, studentsService, type StudentRow } from '@/features/students/service'
import { useSchool } from '@/lib/hooks/use-school'
import { formatMoney } from '@/lib/utils/format'

export default function StudentsPage() {
  const { schoolId, can } = useSchool()
  const students = useSWR(schoolId ? ['students', schoolId] : null, () => studentsService.list(schoolId))
  const classes = useSWR(schoolId ? ['classes', schoolId] : null, () => studentsService.classes(schoolId))
  const [classId, setClassId] = useState('all')
  const [status, setStatus] = useState('actif')

  const rows = useMemo(() => (students.data ?? []).filter((s) => (classId === 'all' || s.classId === classId) && (status === 'all' || s.status === status)), [students.data, classId, status])

  const columns: Column<StudentRow>[] = [
    { id: 'mat', header: 'Matricule', value: (r) => r.matricule, sortable: true, cell: (r) => <span className="font-mono text-xs">{r.matricule}</span> },
    { id: 'name', header: 'Nom, post-nom, prénom', value: (r) => `${r.lastName} ${r.postName} ${r.firstName}`, sortable: true, cell: (r) => <Link href={`/school/students/${r.id}`} className="font-medium hover:text-primary hover:underline">{r.lastName} {r.postName} {r.firstName}</Link> },
    { id: 'gender', header: 'Sexe', value: (r) => r.gender, hideOnMobile: true, cell: (r) => r.gender },
    { id: 'class', header: 'Classe', value: (r) => r.className, sortable: true, cell: (r) => r.className },
    ...(can('finance.view') ? [{ id: 'balance', header: 'Solde dû', align: 'right' as const, value: (r: StudentRow) => r.balance ?? -1, sortable: true, cell: (r: StudentRow) => r.balance === null ? <span className="text-muted-foreground">—</span> : <span className={r.balance > 0 ? 'font-mono text-destructive' : 'font-mono text-muted-foreground'}>{formatMoney(r.balance)}</span> }] : []),
    { id: 'status', header: 'Statut', value: (r) => r.status, cell: (r) => <Status value={r.status} /> },
  ]

  return (
    <RequirePermission permission="students.view">
      <PageHeader
        title="Élèves"
        description="Dossiers des élèves de l'établissement. Le matricule est unique et attribué à l'inscription."
        actions={can('students.manage') && <Button nativeButton={false} render={<Link href="/school/students/new" />}><UserPlus />Inscrire un élève</Button>}
      />
      <DataTable
        data={students.data ? rows : undefined}
        isLoading={students.isLoading}
        error={students.error}
        onRetry={students.mutate}
        columns={columns}
        getRowId={(r) => r.id}
        exportName="eleves"
        printable
        searchPlaceholder="Nom, matricule…"
        toolbar={
          <>
            <Select value={classId} onValueChange={(v) => setClassId(v ?? "")}>
              <SelectTrigger size="sm" className="w-40" aria-label="Filtrer par classe"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Toutes les classes</SelectItem>
                {classes.data?.map((c) => <SelectItem key={c.id} value={c.id}>{getClassFullName(c)}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={status} onValueChange={(v) => setStatus(v ?? "")}>
              <SelectTrigger size="sm" className="w-36" aria-label="Filtrer par statut"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous statuts</SelectItem>
                <SelectItem value="actif">Actifs</SelectItem>
                <SelectItem value="suspendu">Suspendus</SelectItem>
                <SelectItem value="transfere">Transférés</SelectItem>
                <SelectItem value="radie">Radiés</SelectItem>
              </SelectContent>
            </Select>
          </>
        }
      />
    </RequirePermission>
  )
}
