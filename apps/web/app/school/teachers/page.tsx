'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { CalendarClock } from 'lucide-react'
import { PageHeader } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { StatCard, StatGrid } from '@/components/common/stat-card'
import { Status } from '@/components/common/status-badge'
import { DataTable, type Column } from '@/components/tables/data-table'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { TeacherAssignmentDialog } from '@/components/attendance/teacher-assignment-dialog'
import { attendanceService, type SessionRow } from '@/features/attendance/service'
import { useAction, useSchool } from '@/lib/hooks/use-school'
import { formatLongDate } from '@/lib/utils/format'
import type { CourseSession } from '@/types/domain'

export default function TeachersPage() {
  const { schoolId, actor, can } = useSchool()
  const days = attendanceService.schoolDays()
  const [date, setDate] = useState(attendanceService.today())
  const [assignmentsOpen, setAssignmentsOpen] = useState(false)
  const { data, error, isLoading, mutate } = useSWR(schoolId ? ['sessions', schoolId, date] : null, () => attendanceService.sessions(schoolId, date))
  const { exec, pending } = useAction()
  const rows = data ?? []
  const editable = can('staff.presence')

  const columns: Column<SessionRow>[] = [
    { id: 'time', header: 'Horaire', value: (r) => r.start, sortable: true, cell: (r) => <span className="font-mono text-sm">{r.start}–{r.end}</span> },
    { id: 'class', header: 'Classe', value: (r) => r.className, sortable: true, cell: (r) => r.className },
    { id: 'subject', header: 'Cours', value: (r) => r.subjectName, sortable: true, cell: (r) => <span className="font-medium">{r.subjectName}</span> },
    { id: 'teacher', header: 'Enseignant', value: (r) => r.teacherName, sortable: true, cell: (r) => r.teacherName },
    { id: 'status', header: 'Présence au cours', value: (r) => r.teacherStatus, cell: (r) => editable ? (
      <Select value={r.teacherStatus} onValueChange={(v) => exec(() => attendanceService.setSessionStatus(schoolId, r.id, date, v as CourseSession['teacherStatus'], actor), { success: 'Cours mis à jour.', revalidate: ['sessions', 'metrics'] })}>
        <SelectTrigger size="sm" className="w-40" aria-label={`Statut du cours ${r.subjectName}`} disabled={pending}><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="tenue">Tenu</SelectItem><SelectItem value="retard">Retard</SelectItem><SelectItem value="absent">Absent</SelectItem><SelectItem value="non_renseignee">Non renseigné</SelectItem></SelectContent>
      </Select>
    ) : <Status value={r.teacherStatus} /> },
  ]

  return (
    <RequirePermission permission="staff.view">
      <PageHeader
        title="Présence des enseignants aux cours"
        description="Distincte de la présence physique : un enseignant peut être dans l'établissement mais absent à son cours."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {can('staff.manage') && <Button variant="outline" onClick={() => setAssignmentsOpen(true)}><CalendarClock /> Gérer les horaires</Button>}
            <Select value={date} onValueChange={(v) => setDate(v ?? "")}>
              <SelectTrigger className="w-56" aria-label="Date"><SelectValue /></SelectTrigger>
              <SelectContent>{[...days].reverse().map((d) => <SelectItem key={d} value={d}>{formatLongDate(d)}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        }
      />
      <StatGrid>
        <StatCard label="Cours programmés" value={rows.length} />
        <StatCard label="Tenus" value={rows.filter((r) => r.teacherStatus === 'tenue').length} tone="success" />
        <StatCard label="Enseignant absent" value={rows.filter((r) => r.teacherStatus === 'absent').length} tone="danger" />
        <StatCard label="Non renseignés" value={rows.filter((r) => r.teacherStatus === 'non_renseignee').length} tone="warning" />
      </StatGrid>
      <DataTable data={data} isLoading={isLoading} error={error} onRetry={mutate} columns={columns} getRowId={(r) => r.id} exportName="presence-cours" printable searchPlaceholder="Classe, cours, enseignant…" emptyDescription="Aucun cours n’est planifié pour cette date. Le suivi par cours sera disponible après la mise en place des horaires de classe, matières et enseignants." />
      {can('staff.manage') && <TeacherAssignmentDialog schoolId={schoolId} open={assignmentsOpen} onOpenChange={setAssignmentsOpen} />}
    </RequirePermission>
  )
}
