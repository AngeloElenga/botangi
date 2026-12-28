import { apiClient } from '@/lib/api/client'
import { run } from '@/lib/api/run'
import { demoDb, demoId, nowIso } from '@/lib/demo/db'
import { attendanceTrend } from '@/lib/demo/metrics'
import type {
  CourseSession,
  CheckInMethod,
  JustificationStatus,
  StaffMember,
  StaffPresence,
  StaffPresenceStatus,
  TeacherAssignment,
  StudentAttendance,
  StudentAttendanceStatus,
} from '@/types/domain'

export interface RollEntry {
  studentId: string
  name: string
  matricule: string
  status: StudentAttendanceStatus | null
  reason?: string
}

export interface StaffRow extends StaffMember {
  functionLabel: string
  category: string
}

export interface StaffPresenceRow extends StaffPresence {
  staffName: string
  functionLabel: string
  scheduledStart: string
}

export interface SessionRow extends CourseSession {
  teacherName: string
  className: string
  subjectName: string
}

export interface JustificationRow {
  id: string
  kind: 'eleve' | 'personnel'
  personName: string
  context: string
  date: string
  status: string
  reason?: string
  attachmentName?: string
  justification: JustificationStatus
}

export interface AttendanceClassSummary {
  classId: string
  className: string
  groupLabel?: string
  total: number
  present: number
  absent: number
  late: number
  done: boolean
}

interface ApiRollEntry {
  student_id: string
  name: string
  matricule: string
  status: StudentAttendanceStatus | null
  reason: string | null
}

interface ApiStaffPresence extends Omit<StaffPresence, 'schoolId' | 'staffId' | 'recordedBy' | 'method'> {
  school_id: string
  staff_id: string
  staff_name?: string
  function_label?: string
  scheduled_start?: string
  recorded_by: string
  method: CheckInMethod
}

interface ApiStaffMember {
  id: string
  establishment_id: string
  staff_function_id: string
  function_label: string | null
  category: string | null
  matricule: string
  first_name: string
  last_name: string
  gender: 'M' | 'F'
  phone: string
  email: string | null
  status: StaffMember['status']
  scheduled_start: string
  scheduled_end: string
  hired_at: string
}

interface ApiCourseSession extends Omit<CourseSession, 'schoolId' | 'staffId' | 'classId' | 'subjectId' | 'teacherStatus'> {
  school_id: string
  staff_id: string
  class_id: string
  subject_id: string
  teacher_status: CourseSession['teacherStatus']
  teacher_name?: string
  class_name?: string
  class_full_name?: string
  subject_name?: string
}

interface ApiTeacherAssignment {
  id: string
  school_year_id: string
  classroom_id: string
  class_name: string
  academic_course_id: string
  course_name: string
  staff_member_id: string
  teacher_name: string
  day_of_week: number
  start_time: string
  end_time: string
  is_active: boolean
}

export interface TeacherAssignmentRow extends TeacherAssignment {
  schoolYearId: string
  className: string
  courseName: string
  teacherName: string
}

function mapApiTeacherAssignment(row: ApiTeacherAssignment): TeacherAssignmentRow {
  return {
    id: row.id,
    schoolYearId: row.school_year_id,
    classId: row.classroom_id,
    className: row.class_name,
    subjectId: row.academic_course_id,
    courseName: row.course_name,
    staffId: row.staff_member_id,
    teacherName: row.teacher_name,
    dayOfWeek: row.day_of_week,
    start: row.start_time,
    end: row.end_time,
    isActive: row.is_active,
  }
}

interface ApiJustification {
  id: string
  kind: 'eleve' | 'personnel'
  person_name: string
  context: string
  date: string
  status: string
  reason?: string | null
  attachment_name?: string | null
  justification: JustificationStatus
}

function mapApiStaffPresence(row: ApiStaffPresence): StaffPresenceRow {
  return {
    id: row.id,
    schoolId: row.school_id,
    staffId: row.staff_id,
    date: row.date,
    arrival: row.arrival ?? undefined,
    departure: row.departure ?? undefined,
    status: row.status,
    justification: row.justification,
    reason: row.reason ?? undefined,
    method: row.method,
    recordedBy: row.recorded_by,
    staffName: row.staff_name ?? '',
    functionLabel: row.function_label ?? '',
    scheduledStart: row.scheduled_start ?? '',
  }
}

function mapApiCourseSession(row: ApiCourseSession): SessionRow {
  return {
    id: row.id,
    schoolId: row.school_id,
    staffId: row.staff_id,
    classId: row.class_id,
    subjectId: row.subject_id,
    date: row.date,
    start: row.start,
    end: row.end,
    teacherStatus: row.teacher_status,
    teacherName: row.teacher_name ?? '',
    className: row.class_full_name ?? row.class_name ?? '',
    subjectName: row.subject_name ?? '',
  }
}

function audit(action: string, target: string, schoolId: string, actor: string) {
  const db = demoDb()
  db.auditLogs.unshift({ id: demoId('audit'), at: nowIso(), actor, action, target, context: db.schools.find((s) => s.id === schoolId)?.shortName ?? '' })
}

/**
 * Attendance records are persisted by Laravel; demo data is used only in demo mode.
 */
export const attendanceService = {
  today: () => demoDb().today,
  schoolDays: () => demoDb().schoolDays,

  roll: (schoolId: string, classId: string, date: string) =>
    run(
      async () => {
        const response = await apiClient.get<{ data: ApiRollEntry[] }>(`/v1/establishments/${schoolId}/classes/${classId}/attendance`, { query: { date } })
        return response.data.map((row) => ({ studentId: row.student_id, name: row.name, matricule: row.matricule, status: row.status, reason: row.reason ?? undefined }))
      },
      (): RollEntry[] => {
        const db = demoDb()
        return db.students
          .filter((s) => s.schoolId === schoolId && s.classId === classId && s.status === 'actif')
          .sort((a, b) => a.lastName.localeCompare(b.lastName))
          .map((s) => {
            const rec = db.studentAttendance.find((a) => a.studentId === s.id && a.date === date && a.sessionId === 'journee')
            return { studentId: s.id, name: `${s.lastName} ${s.postName} ${s.firstName}`, matricule: s.matricule, status: rec?.status ?? null, reason: rec?.reason }
          })
      },
      150,
    ),

  saveRoll: (schoolId: string, classId: string, date: string, entries: { studentId: string; status: StudentAttendanceStatus; reason?: string }[], actor: string) =>
    run(
      () => apiClient.put<void>(`/v1/establishments/${schoolId}/classes/${classId}/attendance`, {
        date,
        entries: entries.map((entry) => ({ student_id: entry.studentId, status: entry.status, reason: entry.reason })),
      }),
      () => {
        const db = demoDb()
        if (date > db.today) throw new Error("Impossible d'enregistrer un appel pour une date future.")
        for (const e of entries) {
          const st = db.students.find((s) => s.id === e.studentId && s.schoolId === schoolId && s.classId === classId)
          if (!st) throw new Error('Un élève ne fait pas partie de cette classe.')
          const rec = db.studentAttendance.find((a) => a.studentId === e.studentId && a.date === date && a.sessionId === 'journee')
          if (rec) {
            rec.status = e.status
            rec.reason = e.reason?.trim() || undefined
            rec.justification = e.status === 'absent' && rec.reason ? 'en_attente' : 'aucune'
            rec.recordedBy = actor
            rec.recordedAt = nowIso()
          } else {
            db.studentAttendance.push({ id: demoId('att'), schoolId, studentId: e.studentId, classId, date, sessionId: 'journee', status: e.status, justification: e.status === 'absent' && e.reason?.trim() ? 'en_attente' : 'aucune', reason: e.reason?.trim() || undefined, recordedBy: actor, recordedAt: nowIso() } satisfies StudentAttendance)
          }
        }
        audit('Appel enregistré', `${db.classes.find((c) => c.id === classId)?.name} — ${date}`, schoolId, actor)
      },
    ),

  classSummary: (schoolId: string, date: string) =>
    run(
      async () => {
        const response = await apiClient.get<{ data: { class_id: string; class_name: string; class_full_name?: string; group_label?: string | null; total: number; present: number; absent: number; late: number; done: boolean }[] }>(`/v1/establishments/${schoolId}/attendance/summary`, { query: { date } })
        return response.data.map((row) => ({ classId: row.class_id, className: row.class_full_name ?? row.class_name, groupLabel: row.group_label ?? undefined, total: row.total, present: row.present, absent: row.absent, late: row.late, done: row.done }))
      },
      (): AttendanceClassSummary[] => {
        const db = demoDb()
        return db.classes
          .filter((c) => c.schoolId === schoolId)
          .map((c) => {
            const recs = db.studentAttendance.filter((a) => a.classId === c.id && a.date === date && a.sessionId === 'journee')
            return {
              classId: c.id,
              className: c.fullName ?? c.name,
              groupLabel: c.groupLabel ?? c.structureLabel ?? 'Classes',
              total: db.students.filter((s) => s.classId === c.id && s.status === 'actif').length,
              present: recs.filter((r) => r.status === 'present').length,
              absent: recs.filter((r) => r.status === 'absent').length,
              late: recs.filter((r) => r.status === 'retard').length,
              done: recs.length > 0,
            }
          })
      },
    ),

  trend: (schoolId: string) => run(async () => {
    const response = await apiClient.get<{ data: ReturnType<typeof attendanceTrend> }>(`/v1/establishments/${schoolId}/attendance/trend`)
    return response.data
  }, () => attendanceTrend(schoolId)),

  /** Students above the unjustified absence threshold over the visible period */
  alerts: (schoolId: string, threshold = 3) =>
    run(
      async () => {
        const response = await apiClient.get<{ data: { student_id: string; name: string; class_name: string; class_full_name?: string; absences: number; lates: number }[] }>(`/v1/establishments/${schoolId}/attendance/alerts`, { query: { threshold } })
        return response.data.map((row) => ({ studentId: row.student_id, name: row.name, className: row.class_full_name ?? row.class_name, absences: row.absences, lates: row.lates }))
      },
      () => {
        const db = demoDb()
        return db.students
          .filter((s) => s.schoolId === schoolId && s.status === 'actif')
          .map((s) => {
            const recs = db.studentAttendance.filter((a) => a.studentId === s.id && a.sessionId === 'journee')
            const classroom = db.classes.find((c) => c.id === s.classId)
            return {
              studentId: s.id,
              name: `${s.lastName} ${s.postName} ${s.firstName}`,
              className: classroom?.fullName?.trim() || classroom?.name || '',
              absences: recs.filter((r) => r.status === 'absent' && r.justification !== 'acceptee').length,
              lates: recs.filter((r) => r.status === 'retard').length,
            }
          })
          .filter((r) => r.absences >= threshold || r.lates >= threshold + 1)
          .sort((a, b) => b.absences - a.absences)
      },
    ),

  staff: (schoolId: string) =>
    run(
      async () => {
        const response = await apiClient.get<{ data: ApiStaffMember[] }>(`/v1/establishments/${schoolId}/staff`)
        return response.data.map((row) => ({
          id: row.id,
          schoolId: row.establishment_id,
          matricule: row.matricule,
          firstName: row.first_name,
          lastName: row.last_name,
          gender: row.gender,
          functionId: row.staff_function_id,
          phone: row.phone,
          email: row.email ?? undefined,
          status: row.status,
          scheduledStart: row.scheduled_start,
          scheduledEnd: row.scheduled_end,
          hiredAt: row.hired_at,
          functionLabel: row.function_label ?? '',
          category: row.category ?? '',
        }))
      },
      (): StaffRow[] => {
        const db = demoDb()
        return db.staff
          .filter((s) => s.schoolId === schoolId)
          .map((s) => {
            const fn = db.staffFunctions.find((f) => f.id === s.functionId)
            return { ...s, functionLabel: fn?.label ?? '', category: fn?.category ?? '' }
          })
      },
    ),

  staffFunctions: (schoolId: string) => run(() => apiClient.get<import('@/types/domain').StaffFunction[]>(`/schools/${schoolId}/staff-functions`), () => demoDb().staffFunctions.filter((f) => f.schoolId === schoolId)),

  staffPresence: (schoolId: string, date: string) =>
    run(
      async () => {
        const response = await apiClient.get<{ data: ApiStaffPresence[] }>(`/v1/establishments/${schoolId}/staff/presence`, { query: { date } })
        return response.data.map(mapApiStaffPresence)
      },
      (): StaffPresenceRow[] => {
        const db = demoDb()
        return db.staff
          .filter((s) => s.schoolId === schoolId && s.status !== 'parti')
          .map((s) => {
            const p = db.staffPresence.find((x) => x.staffId === s.id && x.date === date)
            const row: StaffPresence = p ?? { id: `pending-${s.id}`, schoolId, staffId: s.id, date, status: 'absent', justification: 'aucune', method: 'manuel', recordedBy: '' }
            return {
              ...row,
              status: p ? p.status : (s.status === 'conge' ? 'conge' : ('non_renseignee' as StaffPresenceStatus)),
              staffName: `${s.firstName} ${s.lastName}`,
              functionLabel: db.staffFunctions.find((f) => f.id === s.functionId)?.label ?? '',
              scheduledStart: s.scheduledStart,
              recordedBy: p?.recordedBy ?? '',
            }
          })
      },
    ),

  checkIn: (schoolId: string, staffId: string, date: string, time: string, actor: string) =>
    run(
      async () => {
        const response = await apiClient.post<{ data: ApiStaffPresence }>(`/v1/establishments/${schoolId}/staff/${staffId}/check-in`, { date, time })
        return mapApiStaffPresence(response.data)
      },
      () => {
        const db = demoDb()
        const staff = db.staff.find((s) => s.id === staffId && s.schoolId === schoolId)
        if (!staff) throw new Error('Membre du personnel introuvable.')
        let p = db.staffPresence.find((x) => x.staffId === staffId && x.date === date)
        if (p?.arrival) throw new Error('Arrivée déjà enregistrée pour cette journée.')
        const late = time > staff.scheduledStart
        if (!p) {
          p = { id: demoId('sp'), schoolId, staffId, date, status: late ? 'retard' : 'present', justification: 'aucune', method: 'manuel', recordedBy: actor }
          db.staffPresence.push(p)
        }
        p.arrival = time
        p.status = late ? 'retard' : 'present'
        p.recordedBy = actor
        audit('Arrivée enregistrée', `${staff.firstName} ${staff.lastName} — ${time}`, schoolId, actor)
        return p
      },
    ),

  checkOut: (schoolId: string, staffId: string, date: string, time: string, actor: string) =>
    run(
      async () => {
        const response = await apiClient.post<{ data: ApiStaffPresence }>(`/v1/establishments/${schoolId}/staff/${staffId}/check-out`, { date, time })
        return mapApiStaffPresence(response.data)
      },
      () => {
        const db = demoDb()
        const p = db.staffPresence.find((x) => x.staffId === staffId && x.date === date && x.schoolId === schoolId)
        if (!p?.arrival) throw new Error("Aucune arrivée enregistrée : impossible d'enregistrer le départ.")
        if (time < p.arrival) throw new Error("L'heure de départ doit être postérieure à l'arrivée.")
        p.departure = time
        audit('Départ enregistré', `${staffId} — ${time}`, schoolId, actor)
        return p
      },
    ),

  setStaffStatus: (schoolId: string, staffId: string, date: string, status: StaffPresenceStatus, reason: string, actor: string) =>
    run(
      async () => {
        const response = await apiClient.put<{ data: ApiStaffPresence }>(`/v1/establishments/${schoolId}/staff/${staffId}/presence`, { date, status, reason })
        return mapApiStaffPresence(response.data)
      },
      () => {
        const db = demoDb()
        let p = db.staffPresence.find((x) => x.staffId === staffId && x.date === date && x.schoolId === schoolId)
        if (!p) {
          p = { id: demoId('sp'), schoolId, staffId, date, status, justification: 'aucune', method: 'manuel', recordedBy: actor }
          db.staffPresence.push(p)
        }
        p.status = status
        p.reason = reason || p.reason
        if (status === 'permission' || status === 'conge') p.justification = 'acceptee'
        audit('Statut de présence modifié', `${staffId} → ${status}`, schoolId, actor)
        return p
      },
    ),

  sessions: (schoolId: string, date: string) =>
    run(
      async () => {
        const response = await apiClient.get<{ data: ApiCourseSession[] }>(`/v1/establishments/${schoolId}/course-sessions`, { query: { date } })
        return response.data.map(mapApiCourseSession)
      },
      (): SessionRow[] => {
        const db = demoDb()
        return db.courseSessions
          .filter((c) => c.schoolId === schoolId && c.date === date)
          .map((c) => {
            const t = db.staff.find((s) => s.id === c.staffId)
            const classroom = db.classes.find((x) => x.id === c.classId)
            return {
              ...c,
              teacherName: t ? `${t.firstName} ${t.lastName}` : '',
              className: classroom?.fullName?.trim() || classroom?.name || '',
              subjectName: db.subjects.find((x) => x.id === c.subjectId)?.name ?? '',
            }
          })
          .sort((a, b) => a.start.localeCompare(b.start))
      },
    ),

  setSessionStatus: (schoolId: string, sessionId: string, date: string, status: CourseSession['teacherStatus'], actor: string) =>
    run(
      () => apiClient.patch<void>(`/v1/establishments/${schoolId}/course-sessions/${sessionId}/status`, { date, teacher_status: status }),
      () => {
        const s = demoDb().courseSessions.find((c) => c.id === sessionId && c.schoolId === schoolId)!
        s.teacherStatus = status
        audit('Présence au cours', `${sessionId} → ${status}`, schoolId, actor)
        return s
      },
    ),

  teacherAssignments: (schoolId: string) =>
    run(
      async () => {
        const response = await apiClient.get<{ data: ApiTeacherAssignment[] }>(`/v1/establishments/${schoolId}/teacher-assignments`)
        return response.data.map(mapApiTeacherAssignment)
      },
      (): TeacherAssignmentRow[] => demoDb().assignments
        .filter((assignment) => demoDb().staff.some((staff) => staff.id === assignment.staffId && staff.schoolId === schoolId))
        .map((assignment, index) => ({
          ...assignment,
          schoolYearId: demoDb().classes.find((classroom) => classroom.id === assignment.classId)?.schoolYearId ?? '',
          className: demoDb().classes.find((classroom) => classroom.id === assignment.classId)?.fullName ?? assignment.classId,
          courseName: demoDb().subjects.find((course) => course.id === assignment.subjectId)?.name ?? '',
          teacherName: (() => { const teacher = demoDb().staff.find((staff) => staff.id === assignment.staffId); return teacher ? `${teacher.firstName} ${teacher.lastName}` : '' })(),
          dayOfWeek: assignment.dayOfWeek ?? (index % 5) + 1,
          start: assignment.start ?? '08:00',
          end: assignment.end ?? '08:50',
          isActive: assignment.isActive ?? true,
        })),
    ),

  createTeacherAssignment: (schoolId: string, input: { classId: string; courseId: string; staffId: string; dayOfWeek: number; start: string; end: string }) =>
    run(
      async () => {
        const response = await apiClient.post<{ data: ApiTeacherAssignment }>(`/v1/establishments/${schoolId}/teacher-assignments`, {
          classroom_id: input.classId,
          academic_course_id: input.courseId,
          staff_member_id: input.staffId,
          day_of_week: input.dayOfWeek,
          start_time: input.start,
          end_time: input.end,
        })
        return mapApiTeacherAssignment(response.data)
      },
      () => {
        const row: TeacherAssignmentRow = {
          id: demoId('ta'), staffId: input.staffId, classId: input.classId, subjectId: input.courseId,
          schoolYearId: demoDb().classes.find((classroom) => classroom.id === input.classId)?.schoolYearId ?? '',
          className: demoDb().classes.find((classroom) => classroom.id === input.classId)?.fullName ?? input.classId,
          courseName: demoDb().subjects.find((course) => course.id === input.courseId)?.name ?? '',
          teacherName: (() => { const teacher = demoDb().staff.find((staff) => staff.id === input.staffId); return teacher ? `${teacher.firstName} ${teacher.lastName}` : '' })(),
          dayOfWeek: input.dayOfWeek, start: input.start, end: input.end, isActive: true,
        }
        demoDb().assignments.push(row)
        return row
      },
    ),

  setTeacherAssignmentActive: (schoolId: string, assignmentId: string, isActive: boolean) =>
    run(
      async () => {
        const response = await apiClient.patch<{ data: ApiTeacherAssignment }>(`/v1/establishments/${schoolId}/teacher-assignments/${assignmentId}`, { is_active: isActive })
        return mapApiTeacherAssignment(response.data)
      },
      () => {
        const row = demoDb().assignments.find((assignment) => assignment.id === assignmentId)
        if (!row) throw new Error('Affectation introuvable.')
        row.isActive = isActive
        return row as TeacherAssignmentRow
      },
    ),

  justifications: (schoolId: string) =>
    run(
      async () => {
        const response = await apiClient.get<{ data: ApiJustification[] }>(`/v1/establishments/${schoolId}/justifications`)
        return response.data.map((row) => ({
          id: row.id,
          kind: row.kind,
          personName: row.person_name,
          context: row.context,
          date: row.date,
          status: row.status,
          reason: row.reason ?? undefined,
          attachmentName: row.attachment_name ?? undefined,
          justification: row.justification,
        }))
      },
      (): JustificationRow[] => {
        const db = demoDb()
        const students: JustificationRow[] = db.studentAttendance
          .filter((a) => a.schoolId === schoolId && a.justification !== 'aucune')
          .map((a) => {
            const st = db.students.find((s) => s.id === a.studentId)
            return {
              id: a.id,
              kind: 'eleve',
              personName: st ? `${st.lastName} ${st.firstName}` : '',
              context: db.classes.find((c) => c.id === a.classId)?.name ?? '',
              date: a.date,
              status: a.status,
              reason: a.reason,
              attachmentName: a.attachmentName,
              justification: a.justification,
            }
          })
        const staff: JustificationRow[] = db.staffPresence
          .filter((p) => p.schoolId === schoolId && p.justification !== 'aucune')
          .map((p) => {
            const m = db.staff.find((s) => s.id === p.staffId)
            return {
              id: p.id,
              kind: 'personnel',
              personName: m ? `${m.firstName} ${m.lastName}` : '',
              context: db.staffFunctions.find((f) => f.id === m?.functionId)?.label ?? '',
              date: p.date,
              status: p.status,
              reason: p.reason,
              justification: p.justification,
            }
          })
        return [...students, ...staff].sort((a, b) => (a.justification === 'en_attente' ? -1 : 1) - (b.justification === 'en_attente' ? -1 : 1) || b.date.localeCompare(a.date))
      },
    ),

  reviewJustification: (schoolId: string, id: string, kind: 'eleve' | 'personnel', decision: 'acceptee' | 'rejetee', actor: string) =>
    run(
      () => apiClient.patch<void>(`/v1/establishments/${schoolId}/justifications/${id}`, { kind, decision }),
      () => {
        const db = demoDb()
        const rec = kind === 'eleve' ? db.studentAttendance.find((a) => a.id === id && a.schoolId === schoolId) : db.staffPresence.find((p) => p.id === id && p.schoolId === schoolId)
        if (!rec) throw new Error('Justification introuvable.')
        rec.justification = decision
        audit(decision === 'acceptee' ? 'Justification acceptée' : 'Justification rejetée', id, schoolId, actor)
      },
    ),
}
