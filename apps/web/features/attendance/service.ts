import { apiClient } from '@/lib/api/client'
import { run } from '@/lib/api/run'
import { demoDb, demoId, nowIso } from '@/lib/demo/db'
import { attendanceTrend } from '@/lib/demo/metrics'
import type {
  CourseSession,
  JustificationStatus,
  StaffMember,
  StaffPresence,
  StaffPresenceStatus,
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

function audit(action: string, target: string, schoolId: string, actor: string) {
  const db = demoDb()
  db.auditLogs.unshift({ id: demoId('audit'), at: nowIso(), actor, action, target, context: db.schools.find((s) => s.id === schoolId)?.shortName ?? '' })
}

/**
 * Endpoint hypotheses:
 *  GET  /schools/{id}/classes/{classId}/attendance?date=YYYY-MM-DD
 *  PUT  /schools/{id}/classes/{classId}/attendance   { date, entries[] }
 *  GET  /schools/{id}/staff/presence?date=           POST /schools/{id}/staff/{staffId}/check-in|check-out
 *  GET  /schools/{id}/course-sessions?date=          PATCH /schools/{id}/course-sessions/{sessionId}
 *  GET  /schools/{id}/justifications                 PATCH /schools/{id}/justifications/{id}
 */
export const attendanceService = {
  today: () => demoDb().today,
  schoolDays: () => demoDb().schoolDays,

  roll: (schoolId: string, classId: string, date: string) =>
    run(
      () => apiClient.get<RollEntry[]>(`/schools/${schoolId}/classes/${classId}/attendance`, { query: { date } }),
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

  saveRoll: (schoolId: string, classId: string, date: string, entries: { studentId: string; status: StudentAttendanceStatus }[], actor: string) =>
    run(
      () => apiClient.put<void>(`/schools/${schoolId}/classes/${classId}/attendance`, { date, entries }),
      () => {
        const db = demoDb()
        if (date > db.today) throw new Error("Impossible d'enregistrer un appel pour une date future.")
        for (const e of entries) {
          const st = db.students.find((s) => s.id === e.studentId && s.schoolId === schoolId && s.classId === classId)
          if (!st) throw new Error('Un élève ne fait pas partie de cette classe.')
          const rec = db.studentAttendance.find((a) => a.studentId === e.studentId && a.date === date && a.sessionId === 'journee')
          if (rec) {
            rec.status = e.status
            rec.recordedBy = actor
            rec.recordedAt = nowIso()
          } else {
            db.studentAttendance.push({ id: demoId('att'), schoolId, studentId: e.studentId, classId, date, sessionId: 'journee', status: e.status, justification: 'aucune', recordedBy: actor, recordedAt: nowIso() } satisfies StudentAttendance)
          }
        }
        audit('Appel enregistré', `${db.classes.find((c) => c.id === classId)?.name} — ${date}`, schoolId, actor)
      },
    ),

  classSummary: (schoolId: string, date: string) =>
    run(
      () => apiClient.get<{ classId: string; className: string; total: number; present: number; absent: number; late: number; done: boolean }[]>(`/schools/${schoolId}/attendance/summary`, { query: { date } }),
      () => {
        const db = demoDb()
        return db.classes
          .filter((c) => c.schoolId === schoolId)
          .map((c) => {
            const recs = db.studentAttendance.filter((a) => a.classId === c.id && a.date === date && a.sessionId === 'journee')
            return {
              classId: c.id,
              className: c.name,
              total: db.students.filter((s) => s.classId === c.id && s.status === 'actif').length,
              present: recs.filter((r) => r.status === 'present').length,
              absent: recs.filter((r) => r.status === 'absent').length,
              late: recs.filter((r) => r.status === 'retard').length,
              done: recs.length > 0,
            }
          })
      },
    ),

  trend: (schoolId: string) => run(() => apiClient.get<ReturnType<typeof attendanceTrend>>(`/schools/${schoolId}/attendance/trend`), () => attendanceTrend(schoolId)),

  /** Students above the unjustified absence threshold over the visible period */
  alerts: (schoolId: string, threshold = 3) =>
    run(
      () => apiClient.get<{ studentId: string; name: string; className: string; absences: number; lates: number }[]>(`/schools/${schoolId}/attendance/alerts`, { query: { threshold } }),
      () => {
        const db = demoDb()
        return db.students
          .filter((s) => s.schoolId === schoolId && s.status === 'actif')
          .map((s) => {
            const recs = db.studentAttendance.filter((a) => a.studentId === s.id && a.sessionId === 'journee')
            return {
              studentId: s.id,
              name: `${s.lastName} ${s.postName} ${s.firstName}`,
              className: db.classes.find((c) => c.id === s.classId)?.name ?? '',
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
      () => apiClient.get<StaffRow[]>(`/schools/${schoolId}/staff`),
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
      () => apiClient.get<StaffPresenceRow[]>(`/schools/${schoolId}/staff/presence`, { query: { date } }),
      (): StaffPresenceRow[] => {
        const db = demoDb()
        return db.staff
          .filter((s) => s.schoolId === schoolId && s.status !== 'parti')
          .map((s) => {
            const p = db.staffPresence.find((x) => x.staffId === s.id && x.date === date)
            const row: StaffPresence = p ?? { id: `pending-${s.id}`, schoolId, staffId: s.id, date, status: 'absent', justification: 'aucune', method: 'manuel', recordedBy: '' }
            return {
              ...row,
              status: p ? p.status : (s.status === 'conge' ? 'conge' : ('absent' as StaffPresenceStatus)),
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
      () => apiClient.post<StaffPresence>(`/schools/${schoolId}/staff/${staffId}/check-in`, { date, time }),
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
      () => apiClient.post<StaffPresence>(`/schools/${schoolId}/staff/${staffId}/check-out`, { date, time }),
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
      () => apiClient.put<StaffPresence>(`/schools/${schoolId}/staff/${staffId}/presence`, { date, status, reason }),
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
      () => apiClient.get<SessionRow[]>(`/schools/${schoolId}/course-sessions`, { query: { date } }),
      (): SessionRow[] => {
        const db = demoDb()
        return db.courseSessions
          .filter((c) => c.schoolId === schoolId && c.date === date)
          .map((c) => {
            const t = db.staff.find((s) => s.id === c.staffId)
            return {
              ...c,
              teacherName: t ? `${t.firstName} ${t.lastName}` : '',
              className: db.classes.find((x) => x.id === c.classId)?.name ?? '',
              subjectName: db.subjects.find((x) => x.id === c.subjectId)?.name ?? '',
            }
          })
          .sort((a, b) => a.start.localeCompare(b.start))
      },
    ),

  setSessionStatus: (schoolId: string, sessionId: string, status: CourseSession['teacherStatus'], actor: string) =>
    run(
      () => apiClient.patch<CourseSession>(`/schools/${schoolId}/course-sessions/${sessionId}`, { teacher_status: status }),
      () => {
        const s = demoDb().courseSessions.find((c) => c.id === sessionId && c.schoolId === schoolId)!
        s.teacherStatus = status
        audit('Présence au cours', `${sessionId} → ${status}`, schoolId, actor)
        return s
      },
    ),

  justifications: (schoolId: string) =>
    run(
      () => apiClient.get<JustificationRow[]>(`/schools/${schoolId}/justifications`),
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
      () => apiClient.patch<void>(`/schools/${schoolId}/justifications/${id}`, { kind, decision }),
      () => {
        const db = demoDb()
        const rec = kind === 'eleve' ? db.studentAttendance.find((a) => a.id === id && a.schoolId === schoolId) : db.staffPresence.find((p) => p.id === id && p.schoolId === schoolId)
        if (!rec) throw new Error('Justification introuvable.')
        rec.justification = decision
        audit(decision === 'acceptee' ? 'Justification acceptée' : 'Justification rejetée', id, schoolId, actor)
      },
    ),
}
