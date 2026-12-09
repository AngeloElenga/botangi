'use client'

import useSWR from 'swr'
import { PageHeader, Section } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { DataTable, type Column } from '@/components/tables/data-table'
import { Progress } from '@/components/ui/progress'
import { studentsService, type ClassRow } from '@/features/students/service'
import { useSchool } from '@/lib/hooks/use-school'
import { formatDate } from '@/lib/utils/format'

const ENROLL: Record<string, string> = { inscription: 'Inscription', reinscription: 'Réinscription', transfert_entrant: 'Transfert entrant', changement_classe: 'Changement de classe' }

const columns: Column<ClassRow>[] = [
  { id: 'name', header: 'Classe', value: (r) => r.name, sortable: true, cell: (r) => <div className="flex flex-col"><span className="font-medium">{r.name}</span>{r.option && <span className="text-xs text-muted-foreground">{r.option}</span>}</div> },
  { id: 'section', header: 'Section', value: (r) => r.sectionLabel, sortable: true, cell: (r) => r.sectionLabel },
  { id: 'level', header: 'Niveau', value: (r) => r.level, hideOnMobile: true, cell: (r) => r.level },
  { id: 'fill', header: 'Effectif', value: (r) => r.studentCount, sortable: true, cell: (r) => (
    <div className="flex min-w-32 items-center gap-2"><Progress value={(r.studentCount / r.capacity) * 100} className="h-1.5" aria-label={`Remplissage ${r.name}`} /><span className="font-mono text-xs">{r.studentCount}/{r.capacity}</span></div>
  ) },
]

export default function ClassesPage() {
  const { schoolId } = useSchool()
  const classes = useSWR(schoolId ? ['classes', schoolId] : null, () => studentsService.classes(schoolId))
  const enrollments = useSWR(schoolId ? ['enrollments', schoolId] : null, () => studentsService.enrollments(schoolId))
  return (
    <RequirePermission permission="students.view">
      <PageHeader title="Classes et inscriptions" description="Organisation des classes par section et mouvements d'inscription de l'année." />
      <DataTable data={classes.data} isLoading={classes.isLoading} error={classes.error} columns={columns} getRowId={(r) => r.id} exportName="classes" />
      <Section title="Derniers mouvements">
        <ul className="flex flex-col divide-y text-sm">
          {(enrollments.data ?? []).slice(0, 12).map((e) => (
            <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span><span className="font-medium">{e.studentName}</span> — {ENROLL[e.type]} en {e.className}</span>
              <span className="text-xs text-muted-foreground">{formatDate(e.date)}</span>
            </li>
          ))}
        </ul>
      </Section>
    </RequirePermission>
  )
}
