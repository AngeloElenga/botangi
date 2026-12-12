'use client'

import { useEffect, useState } from 'react'
import useSWR from 'swr'
import { Plus } from 'lucide-react'
import { PageHeader, Section } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { EmptyState } from '@/components/common/states'
import { DataTable, type Column } from '@/components/tables/data-table'
import { Progress } from '@/components/ui/progress'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { CreateClassDialog } from '@/features/students/create-class-dialog'
import { studentsService, type ClassRow } from '@/features/students/service'
import { tenancyService } from '@/features/tenancy/service'
import { useSchool } from '@/lib/hooks/use-school'
import { formatDate } from '@/lib/utils/format'

const ENROLL: Record<string, string> = { inscription: 'Inscription', reinscription: 'Réinscription', transfert_entrant: 'Transfert entrant', changement_classe: 'Changement de classe' }

const columns: Column<ClassRow>[] = [
  { id: 'name', header: 'Classe', value: (r) => r.name, sortable: true, cell: (r) => <div className="flex flex-col"><span className="font-medium">{r.name}</span>{r.option && <span className="text-xs text-muted-foreground">{r.option}</span>}</div> },
  { id: 'structure', header: 'Structure', value: (r) => r.structureLabel ?? r.sectionLabel, sortable: true, cell: (r) => r.structureLabel ?? r.sectionLabel },
  { id: 'fill', header: 'Effectif', value: (r) => r.studentCount, sortable: true, cell: (r) => (
    <div className="flex min-w-32 items-center gap-2"><Progress value={(r.studentCount / r.capacity) * 100} className="h-1.5" aria-label={`Remplissage ${r.name}`} /><span className="font-mono text-xs">{r.studentCount}/{r.capacity}</span></div>
  ) },
]

export default function ClassesPage() {
  const { schoolId, can } = useSchool()
  const years = useSWR(schoolId ? ['school-years', schoolId] : null, () => tenancyService.schoolYears(schoolId))
  const [schoolYearId, setSchoolYearId] = useState('')
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    const items = years.data ?? []
    if (items.some((year) => year.id === schoolYearId)) return
    setSchoolYearId(items.find((year) => year.isCurrent)?.id ?? items[0]?.id ?? '')
  }, [schoolYearId, years.data])

  const classes = useSWR(schoolId ? ['classes', schoolId, schoolYearId] : null, () => studentsService.classes(schoolId, schoolYearId || undefined))
  const enrollments = useSWR(schoolId ? ['enrollments', schoolId] : null, () => studentsService.enrollments(schoolId))
  const noSchoolYears = !years.isLoading && !years.error && (years.data?.length ?? 0) === 0
  const noClasses = !years.isLoading && !years.error && !classes.isLoading && !classes.error && (classes.data?.length ?? 0) === 0

  return (
    <RequirePermission permission="students.view">
      <PageHeader
        title="Classes et inscriptions"
        description="Classes rattachées à la structure et à l’année scolaire de l’établissement."
        actions={<div className="flex flex-wrap gap-2">
          {years.data && years.data.length > 0 && <Select value={schoolYearId} onValueChange={(value) => setSchoolYearId(value ?? '')}>
            <SelectTrigger className="w-48"><SelectValue placeholder="Année scolaire" /></SelectTrigger>
            <SelectContent>{years.data.map((year) => <SelectItem key={year.id} value={year.id}>{year.label}{year.isCurrent ? ' · Active' : ''}</SelectItem>)}</SelectContent>
          </Select>}
          {can('settings.manage') && <Button onClick={() => setCreating(true)}><Plus />Nouvelle classe</Button>}
        </div>}
      />
      {noSchoolYears ? (
        <EmptyState
          title="Aucune année scolaire configurée"
          description="Les classes dépendent d’une année scolaire. Un administrateur doit d’abord créer l’année et vérifier la structure de l’établissement dans Plateforme → Établissements → Années et structure."
        />
      ) : noClasses ? (
        <EmptyState
          title="Aucune classe pour cette année"
          description={can('settings.manage')
            ? 'Les niveaux, options et filières forment la structure. Les classes concrètes (par exemple 1re A ou 1re B) se créent séparément ici, avec leur capacité.'
            : 'Les niveaux et options ne sont pas des classes. Demande à un directeur d’établissement de créer les classes et leurs capacités. Pour inscrire des élèves, elles doivent appartenir à l’année scolaire active.'}
          action={can('settings.manage') && years.data && years.data.length > 0
            ? <Button onClick={() => setCreating(true)}><Plus />Créer la première classe</Button>
            : undefined}
        />
      ) : (
        <DataTable data={classes.data} isLoading={classes.isLoading} error={classes.error} onRetry={classes.mutate} columns={columns} getRowId={(r) => r.id} exportName="classes" />
      )}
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
      {creating && <CreateClassDialog schoolId={schoolId} selectedSchoolYearId={schoolYearId} onOpenChange={setCreating} />}
    </RequirePermission>
  )
}
