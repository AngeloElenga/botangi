import { apiClient } from '@/lib/api/client'
import { run } from '@/lib/api/run'
import { demoDb, demoId, nowIso } from '@/lib/demo/db'
import type { ClassRoom, Enrollment, Guardian, GuardianLink, Section, Student, StudentStatus } from '@/types/domain'

export interface StudentRow extends Student {
  className: string
  primaryGuardian?: string
  balance: number
}

export interface ClassRow extends ClassRoom {
  sectionLabel: string
  studentCount: number
  titularName?: string
}

export interface GuardianRow extends Guardian {
  children: { id: string; name: string; className: string }[]
}

export interface StudentInput {
  lastName: string
  postName: string
  firstName: string
  gender: 'M' | 'F'
  birthDate: string
  birthPlace: string
  address: string
  classId: string
  guardian: { existingId?: string; fullName: string; phone: string; email?: string; relation: GuardianLink['relation'] }
}

function audit(action: string, target: string, schoolId: string) {
  const db = demoDb()
  db.auditLogs.unshift({ id: demoId('audit'), at: nowIso(), actor: 'Secrétariat', action, target, context: db.schools.find((s) => s.id === schoolId)?.shortName ?? '' })
}

function studentBalance(studentId: string) {
  const db = demoDb()
  const due = db.charges.filter((c) => c.studentId === studentId).reduce((s, c) => s + c.amount - c.discount, 0)
  const paid = db.payments.filter((p) => p.studentId === studentId && p.status === 'valide').reduce((s, p) => s + p.amount, 0)
  return due - paid
}

/**
 * Endpoint hypotheses:
 *  GET/POST /schools/{id}/students   GET/PATCH /schools/{id}/students/{studentId}
 *  POST /schools/{id}/students/{studentId}/transfer|class-change|status
 *  GET /schools/{id}/classes  GET /schools/{id}/guardians  GET /schools/{id}/enrollments
 */
export const studentsService = {
  list: (schoolId: string) =>
    run(
      () => apiClient.get<StudentRow[]>(`/schools/${schoolId}/students`),
      (): StudentRow[] => {
        const db = demoDb()
        return db.students
          .filter((s) => s.schoolId === schoolId)
          .map((s) => {
            const link = db.guardianLinks.find((l) => l.studentId === s.id && l.isPrimary) ?? db.guardianLinks.find((l) => l.studentId === s.id)
            return {
              ...s,
              className: db.classes.find((c) => c.id === s.classId)?.name ?? '',
              primaryGuardian: db.guardians.find((g) => g.id === link?.guardianId)?.fullName,
              balance: studentBalance(s.id),
            }
          })
      },
    ),

  get: (schoolId: string, studentId: string) =>
    run(
      () => apiClient.get<StudentDetail>(`/schools/${schoolId}/students/${studentId}`),
      (): StudentDetail => {
        const db = demoDb()
        const student = db.students.find((s) => s.id === studentId && s.schoolId === schoolId)
        if (!student) throw new Error('Élève introuvable dans cet établissement.')
        const links = db.guardianLinks.filter((l) => l.studentId === studentId)
        return {
          student,
          className: db.classes.find((c) => c.id === student.classId)?.name ?? '',
          guardians: links.map((l) => ({ ...db.guardians.find((g) => g.id === l.guardianId)!, relation: l.relation, isPrimary: l.isPrimary })),
          enrollments: db.enrollments
            .filter((e) => e.studentId === studentId)
            .map((e) => ({ ...e, className: db.classes.find((c) => c.id === e.classId)?.name ?? '' }))
            .sort((a, b) => b.date.localeCompare(a.date)),
          attendance: db.studentAttendance.filter((a) => a.studentId === studentId && a.sessionId === 'journee').sort((a, b) => b.date.localeCompare(a.date)),
          charges: db.charges
            .filter((c) => c.studentId === studentId)
            .map((c) => {
              const paid = db.payments.filter((p) => p.chargeId === c.id && p.status === 'valide').reduce((s, p) => s + p.amount, 0)
              return { ...c, label: db.fees.find((f) => f.id === c.feeId)?.label ?? '', paid }
            }),
          payments: db.payments.filter((p) => p.studentId === studentId).sort((a, b) => b.date.localeCompare(a.date)),
          balance: studentBalance(studentId),
        }
      },
    ),

  create: (schoolId: string, input: StudentInput) =>
    run(
      () => apiClient.post<Student>(`/schools/${schoolId}/students`, input),
      () => {
        const db = demoDb()
        const school = db.schools.find((s) => s.id === schoolId)!
        const klass = db.classes.find((c) => c.id === input.classId && c.schoolId === schoolId)
        if (!klass) throw new Error('Classe invalide pour cet établissement.')
        const count = db.students.filter((s) => s.schoolId === schoolId && s.classId === klass.id && s.status === 'actif').length
        if (count >= klass.capacity) throw new Error(`La classe ${klass.name} a atteint sa capacité (${klass.capacity}).`)
        const seq = db.students.filter((s) => s.schoolId === schoolId).length + 1
        const year = db.years.find((y) => y.schoolId === schoolId && y.status === 'en_cours')!
        const student: Student = {
          id: demoId('st'),
          schoolId,
          matricule: `${school.code}-${year.label.slice(2, 4)}-${String(seq).padStart(4, '0')}`,
          lastName: input.lastName.trim().toUpperCase(),
          postName: input.postName.trim().toUpperCase(),
          firstName: input.firstName.trim(),
          gender: input.gender,
          birthDate: input.birthDate,
          birthPlace: input.birthPlace,
          address: input.address,
          classId: klass.id,
          status: 'actif',
          guardianIds: [],
          enrolledAt: db.today,
        }
        let guardianId = input.guardian.existingId
        if (!guardianId) {
          const existing = db.guardians.find((g) => g.phone.replace(/\s/g, '') === input.guardian.phone.replace(/\s/g, ''))
          if (existing) guardianId = existing.id
          else {
            const g: Guardian = { id: demoId('g'), fullName: input.guardian.fullName, phone: input.guardian.phone, email: input.guardian.email, address: input.address }
            db.guardians.push(g)
            guardianId = g.id
          }
        }
        student.guardianIds = [guardianId]
        db.students.push(student)
        db.guardianLinks.push({ guardianId, studentId: student.id, relation: input.guardian.relation, isPrimary: true })
        db.enrollments.push({ id: demoId('en'), studentId: student.id, schoolId, classId: klass.id, yearId: year.id, type: 'inscription', date: db.today })
        // Apply class fees automatically
        db.fees
          .filter((f) => f.schoolId === schoolId && (f.classIds === 'all' || f.classIds.includes(klass.id)))
          .forEach((f) => db.charges.push({ id: demoId('ch'), schoolId, studentId: student.id, feeId: f.id, amount: f.amount, discount: 0, currency: f.currency }))
        audit('Élève inscrit', `${student.lastName} ${student.firstName} — ${klass.name}`, schoolId)
        return student
      },
    ),

  changeClass: (schoolId: string, studentId: string, classId: string, note: string) =>
    run(
      () => apiClient.post<Student>(`/schools/${schoolId}/students/${studentId}/class-change`, { class_id: classId, note }),
      () => {
        const db = demoDb()
        const st = db.students.find((s) => s.id === studentId && s.schoolId === schoolId)!
        const klass = db.classes.find((c) => c.id === classId && c.schoolId === schoolId)
        if (!klass) throw new Error('Classe invalide.')
        st.classId = classId
        const year = db.years.find((y) => y.schoolId === schoolId && y.status === 'en_cours')!
        db.enrollments.push({ id: demoId('en'), studentId, schoolId, classId, yearId: year.id, type: 'changement_classe', date: db.today, note })
        audit('Changement de classe', `${st.lastName} ${st.firstName} → ${klass.name}`, schoolId)
        return st
      },
    ),

  setStatus: (schoolId: string, studentId: string, status: StudentStatus, reason: string) =>
    run(
      () => apiClient.post<Student>(`/schools/${schoolId}/students/${studentId}/status`, { status, reason }),
      () => {
        const db = demoDb()
        const st = db.students.find((s) => s.id === studentId && s.schoolId === schoolId)!
        st.status = status
        if (status === 'transfere') {
          const year = db.years.find((y) => y.schoolId === schoolId && y.status === 'en_cours')!
          db.enrollments.push({ id: demoId('en'), studentId, schoolId, classId: st.classId, yearId: year.id, type: 'transfert_entrant', date: db.today, note: `Transfert sortant — ${reason}` })
        }
        audit(`Statut élève : ${status}`, `${st.lastName} ${st.firstName} — ${reason}`, schoolId)
        return st
      },
    ),

  classes: (schoolId: string) =>
    run(
      () => apiClient.get<ClassRow[]>(`/schools/${schoolId}/classes`),
      (): ClassRow[] => {
        const db = demoDb()
        return db.classes
          .filter((c) => c.schoolId === schoolId)
          .map((c) => {
            const t = db.staff.find((s) => s.id === c.titularId)
            return {
              ...c,
              sectionLabel: db.sections.find((s) => s.id === c.sectionId)?.label ?? '',
              studentCount: db.students.filter((s) => s.classId === c.id && s.status === 'actif').length,
              titularName: t ? `${t.firstName} ${t.lastName}` : undefined,
            }
          })
      },
    ),

  sections: (schoolId: string) => run(() => apiClient.get<Section[]>(`/schools/${schoolId}/sections`), () => demoDb().sections.filter((s) => s.schoolId === schoolId)),

  enrollments: (schoolId: string) =>
    run(
      () => apiClient.get<(Enrollment & { studentName: string; className: string })[]>(`/schools/${schoolId}/enrollments`),
      () => {
        const db = demoDb()
        return db.enrollments
          .filter((e) => e.schoolId === schoolId)
          .map((e) => {
            const st = db.students.find((s) => s.id === e.studentId)
            return { ...e, studentName: st ? `${st.lastName} ${st.postName} ${st.firstName}` : '', className: db.classes.find((c) => c.id === e.classId)?.name ?? '' }
          })
          .sort((a, b) => b.date.localeCompare(a.date))
      },
    ),

  guardians: (schoolId: string) =>
    run(
      () => apiClient.get<GuardianRow[]>(`/schools/${schoolId}/guardians`),
      (): GuardianRow[] => {
        const db = demoDb()
        const studentIds = new Set(db.students.filter((s) => s.schoolId === schoolId).map((s) => s.id))
        const map = new Map<string, GuardianRow>()
        db.guardianLinks
          .filter((l) => studentIds.has(l.studentId))
          .forEach((l) => {
            const g = db.guardians.find((x) => x.id === l.guardianId)
            const st = db.students.find((s) => s.id === l.studentId)!
            if (!g) return
            const row = map.get(g.id) ?? { ...g, children: [] }
            row.children.push({ id: st.id, name: `${st.lastName} ${st.firstName}`, className: db.classes.find((c) => c.id === st.classId)?.name ?? '' })
            map.set(g.id, row)
          })
        return [...map.values()]
      },
    ),
}

export interface StudentDetail {
  student: Student
  className: string
  guardians: (Guardian & { relation: GuardianLink['relation']; isPrimary: boolean })[]
  enrollments: (Enrollment & { className: string })[]
  attendance: import('@/types/domain').StudentAttendance[]
  charges: (import('@/types/domain').StudentCharge & { label: string; paid: number })[]
  payments: import('@/types/domain').StudentPayment[]
  balance: number
}
