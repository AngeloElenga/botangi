'use client'

import { useEffect, useState } from 'react'
import useSWR from 'swr'
import { Pencil, Plus, WandSparkles } from 'lucide-react'
import { PageHeader, Section } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { EmptyState } from '@/components/common/states'
import { DataTable, type Column } from '@/components/tables/data-table'
import { Progress } from '@/components/ui/progress'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { CreateClassDialog } from '@/features/students/create-class-dialog'
import { EditClassDialog } from '@/features/students/edit-class-dialog'
import { getClassFullName, studentsService, type ClassRow } from '@/features/students/service'
import { tenancyService } from '@/features/tenancy/service'
import { useAction, useSchool } from '@/lib/hooks/use-school'
import { formatDate } from '@/lib/utils/format'

const ENROLL: Record<string, string> = { inscription: 'Inscription', reinscription: 'Réinscription', transfert_entrant: 'Transfert entrant', changement_classe: 'Changement de classe' }

export default function ClassesPage() {
  const { schoolId, can } = useSchool()
  const { exec, pending } = useAction()
  const years = useSWR(schoolId ? ['school-years', schoolId] : null, () => tenancyService.schoolYears(schoolId))
  const [schoolYearId, setSchoolYearId] = useState('')
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<ClassRow | null>(null)

  useEffect(() => {
    const items = years.data ?? []
    if (items.some((year) => year.id === schoolYearId)) return
    setSchoolYearId(items.find((year) => year.isCurrent)?.id ?? items[0]?.id ?? '')
  }, [schoolYearId, years.data])

  const classes = useSWR(schoolId ? ['classes', schoolId, schoolYearId] : null, () => studentsService.classes(schoolId, schoolYearId || undefined))
  const enrollments = useSWR(schoolId ? ['enrollments', schoolId] : null, () => studentsService.enrollments(schoolId))
  const noSchoolYears = !years.isLoading && !years.error && (years.data?.length ?? 0) === 0
  const noClasses = !years.isLoading && !years.error && !classes.isLoading && !classes.error && (classes.data?.length ?? 0) === 0
  const columns: Column<ClassRow>[] = [
    { id: 'name', header: 'Classe', value: getClassFullName, sortable: true, cell: (row) => <span className="font-medium">{getClassFullName(row)}</span> },
    { id: 'fill', header: 'Effectif', value: (row) => row.studentCount, sortable: true, cell: (row) => (
      <div className="flex min-w-32 items-center gap-2"><Progress value={row.capacity > 0 ? (row.studentCount / row.capacity) * 100 : 0} className="h-1.5" aria-label={`Remplissage ${getClassFullName(row)}`} /><span className={`font-mono text-xs ${row.capacityExceeded ? 'text-destructive' : ''}`}>{row.studentCount}/{row.capacity}</span></div>
    ) },
    { id: 'titular', header: 'Titulaire', value: (row) => row.titularName ?? '', cell: (row) => row.titularName ?? <span className="text-muted-foreground">Non attribué</span> },
    ...(can('settings.manage') ? [{ id: 'actions', header: '', value: () => '', cell: (row: ClassRow) => <Button variant="outline" size="sm" onClick={() => setEditing(row)}><Pencil />Modifier</Button> }] : []),
  ]

  const generateClasses = () => exec(
    () => studentsService.generateClasses(schoolId, schoolYearId),
    { success: 'Génération des classes terminée.', revalidate: ['classes', 'attendance-summary', 'students'] },
  )

  return (
    <RequirePermission permission="students.view">
      <PageHeader
        title="Classes et inscriptions"
        description="Botangi nomme les classes depuis la structure pédagogique. Générez une classe par niveau; ajoutez une division si vous avez plusieurs salles."
        actions={<div className="flex flex-wrap gap-2">
          {years.data && years.data.length > 0 && <Select value={schoolYearId} onValueChange={(value) => setSchoolYearId(value ?? '')}>
            <SelectTrigger className="w-48"><SelectValue placeholder="Année scolaire" /></SelectTrigger>
            <SelectContent>{years.data.map((year) => <SelectItem key={year.id} value={year.id}>{year.label}{year.isCurrent ? ' · Active' : ''}</SelectItem>)}</SelectContent>
          </Select>}
          {can('settings.manage') && schoolYearId && <>
            <Button disabled={pending} onClick={generateClasses}><WandSparkles />Générer depuis la structure</Button>
            <Button variant="outline" disabled={pending} onClick={() => setCreating(true)}><Plus />Ajouter une salle manuellement</Button>
          </>}
        </div>}
      />
      {noSchoolYears ? (
        <EmptyState
          title="Aucune année scolaire configurée"
          description="Les classes dépendent d’une année scolaire et d’un niveau pédagogique. Configurez-les depuis Paramètres de votre établissement avant de créer les classes."
        />
      ) : noClasses ? (
        <EmptyState
          title="Aucune classe pour cette année"
          description={can('settings.manage')
            ? 'Les niveaux, options et filières forment la structure. Une seule salle peut garder le nom du niveau; ajoutez A, B… uniquement si plusieurs salles existent.'
            : 'Les niveaux et options ne sont pas des classes. Demande à un directeur d’établissement de créer les classes et leurs capacités. Pour inscrire des élèves, elles doivent appartenir à l’année scolaire active.'}
          action={can('settings.manage') && years.data && years.data.length > 0
            ? <Button variant="outline" onClick={() => setCreating(true)}><Plus />Ajouter une salle manuellement</Button>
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
      {editing && <EditClassDialog schoolId={schoolId} classroom={editing} onOpenChange={(open) => { if (!open) setEditing(null) }} />}
    </RequirePermission>
  )
}
