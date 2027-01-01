'use client'

import { useMemo, useState } from 'react'
import useSWR from 'swr'
import { CalendarClock, Plus, Power, PowerOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { attendanceService } from '@/features/attendance/service'
import { pedagogyService } from '@/features/pedagogy/service'
import { studentsService } from '@/features/students/service'
import { useAction } from '@/lib/hooks/use-school'

const WEEKDAYS = [
  { value: 1, label: 'Lundi' },
  { value: 2, label: 'Mardi' },
  { value: 3, label: 'Mercredi' },
  { value: 4, label: 'Jeudi' },
  { value: 5, label: 'Vendredi' },
  { value: 6, label: 'Samedi' },
  { value: 7, label: 'Dimanche' },
]

const selectClass = 'h-9 w-full min-w-0 rounded-lg border border-input bg-background px-3 text-sm text-foreground'

export function TeacherAssignmentDialog({ schoolId, open, onOpenChange }: { schoolId: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { exec, pending } = useAction()
  const [classId, setClassId] = useState('')
  const [courseId, setCourseId] = useState('')
  const [staffId, setStaffId] = useState('')
  const [dayOfWeek, setDayOfWeek] = useState('1')
  const [start, setStart] = useState('08:00')
  const [end, setEnd] = useState('08:50')

  const assignments = useSWR(open && schoolId ? ['teacher-assignments', schoolId] : null, () => attendanceService.teacherAssignments(schoolId))
  const classes = useSWR(open && schoolId ? ['classes', schoolId] : null, () => studentsService.classes(schoolId))
  const staff = useSWR(open && schoolId ? ['staff', schoolId] : null, () => attendanceService.staff(schoolId))
  const courses = useSWR(open && schoolId ? ['teacher-assignment-courses', schoolId] : null, () => pedagogyService.teacherAssignmentCourses(schoolId))

  const selectedClass = classes.data?.find((row) => row.id === classId)
  const availableCourses = useMemo(() => courses.data?.filter((course) => course.isActive !== false && (!selectedClass?.academicStructureNodeId || course.academicStructureNodeId === selectedClass.academicStructureNodeId)) ?? [], [courses.data, selectedClass?.academicStructureNodeId])
  const teachers = staff.data?.filter((row) => row.category === 'enseignant' && row.status === 'actif') ?? []

  const create = async () => {
    const result = await exec(
      () => attendanceService.createTeacherAssignment(schoolId, {
        classId,
        courseId,
        staffId,
        dayOfWeek: Number(dayOfWeek),
        start,
        end,
      }),
      { success: 'Cours affecté à l’enseignant.', revalidate: ['teacher-assignments', 'sessions'] },
    )
    if (result) {
      setCourseId('')
      assignments.mutate()
    }
  }

  const toggleActive = (id: string, active: boolean) => exec(
    () => attendanceService.setTeacherAssignmentActive(schoolId, id, !active),
    { success: active ? 'Horaire désactivé.' : 'Horaire réactivé.', revalidate: ['teacher-assignments', 'sessions'] },
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Horaires et affectations des enseignants</DialogTitle>
          <DialogDescription>Associez un enseignant à un cours, une classe et un créneau de l’année scolaire active. Un horaire ne peut pas se chevaucher pour la même classe ou le même enseignant.</DialogDescription>
        </DialogHeader>

        <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="grid min-w-0 gap-1.5 text-sm font-medium">Classe
            <select className={selectClass} value={classId} onChange={(event) => { setClassId(event.target.value); setCourseId('') }}>
              <option value="">Choisir une classe…</option>
              {classes.data?.map((row) => <option key={row.id} value={row.id}>{row.fullName || row.name}</option>)}
            </select>
          </label>
          <label className="grid min-w-0 gap-1.5 text-sm font-medium">Cours
            <select className={selectClass} value={courseId} onChange={(event) => setCourseId(event.target.value)} disabled={!classId}>
              <option value="">Choisir un cours…</option>
              {availableCourses.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
            </select>
          </label>
          <label className="grid min-w-0 gap-1.5 text-sm font-medium">Enseignant
            <select className={selectClass} value={staffId} onChange={(event) => setStaffId(event.target.value)}>
              <option value="">Choisir un enseignant…</option>
              {teachers.map((row) => <option key={row.id} value={row.id}>{row.firstName} {row.lastName}</option>)}
            </select>
          </label>
          <label className="grid min-w-0 gap-1.5 text-sm font-medium">Jour
            <select className={selectClass} value={dayOfWeek} onChange={(event) => setDayOfWeek(event.target.value)}>
              {WEEKDAYS.map((day) => <option key={day.value} value={day.value}>{day.label}</option>)}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="grid min-w-0 gap-1.5 text-sm font-medium">Début<Input type="time" value={start} onChange={(event) => setStart(event.target.value)} /></label>
            <label className="grid min-w-0 gap-1.5 text-sm font-medium">Fin<Input type="time" value={end} onChange={(event) => setEnd(event.target.value)} /></label>
          </div>
          <div className="flex items-end">
            <Button className="w-full" disabled={pending || !classId || !courseId || !staffId || !start || !end} onClick={create}><Plus /> Ajouter l’horaire</Button>
          </div>
        </div>

        {courses.error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">Impossible de charger les cours. Vérifiez votre accès puis réessayez.</p>}
        {!teachers.length && !staff.isLoading && <p className="rounded-lg border border-amber-300/50 bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">Aucun enseignant actif n’est enregistré. Ajoutez d’abord la personne dans Personnel avec une fonction de catégorie « Enseignant ».</p>}
        {classId && !availableCourses.length && !courses.isLoading && !courses.error && <p className="text-sm text-muted-foreground">Aucun cours actif n’est configuré pour le niveau de cette classe. Configurez les cours dans Pédagogie avant de créer son horaire.</p>}

        <section className="min-w-0 border-t pt-3">
          <h3 className="mb-2 flex items-center gap-2 font-medium"><CalendarClock className="size-4" /> Horaires enregistrés</h3>
          {assignments.isLoading ? <p className="text-sm text-muted-foreground">Chargement des horaires…</p> : !assignments.data?.length ? <p className="text-sm text-muted-foreground">Aucun horaire n’est configuré pour l’année active.</p> : (
            <div className="max-h-64 space-y-2 overflow-y-auto">
              {assignments.data.map((row) => <div key={row.id} className="flex min-w-0 items-center justify-between gap-3 rounded-lg border p-2.5 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-medium">{row.className} · {row.courseName}</p>
                  <p className="truncate text-muted-foreground">{row.teacherName} · {WEEKDAYS.find((day) => day.value === row.dayOfWeek)?.label} · {row.start}–{row.end}</p>
                </div>
                <Button variant="outline" size="sm" disabled={pending} onClick={() => toggleActive(row.id, row.isActive ?? true)} aria-label={row.isActive ? 'Désactiver cet horaire' : 'Réactiver cet horaire'}>
                  {row.isActive ? <><PowerOff /> Désactiver</> : <><Power /> Réactiver</>}
                </Button>
              </div>)}
            </div>
          )}
        </section>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Fermer</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
