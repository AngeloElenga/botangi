import { apiClient } from '@/lib/api/client'
import { run } from '@/lib/api/run'
import { demoDb } from '@/lib/demo/db'
import { computeReportCards, type ReportCard } from '@/features/pedagogy/service'
import type { Announcement, StudentAttendance, StudentPayment } from '@/types/domain'

export interface ChildSummary {
  studentId: string
  name: string
  matricule: string
  className: string
  schoolId: string
  schoolName: string
  organizationName: string
  attendanceRate: number
  absences: number
  lates: number
  due: number
  paid: number
  balance: number
  latestAverage: number | null
}

export interface ChildDetail extends ChildSummary {
  attendance: StudentAttendance[]
  payments: (StudentPayment & { feeLabel: string })[]
  charges: { label: string; due: number; paid: number }[]
  reportCards: { periodLabel: string; card: ReportCard | null }[]
  announcements: Announcement[]
}

/** Only children explicitly linked to this guardian are ever returned (server-enforced in API mode). */
function linkedStudentIds(guardianId: string) {
  return demoDb().guardianLinks.filter((l) => l.guardianId === guardianId).map((l) => l.studentId)
}

function summary(studentId: string): ChildSummary {
  const db = demoDb()
  const s = db.students.find((x) => x.id === studentId)!
  const school = db.schools.find((x) => x.id === s.schoolId)!
  const att = db.studentAttendance.filter((a) => a.studentId === s.id && a.sessionId === 'journee')
  const ok = att.filter((a) => a.status === 'present' || a.status === 'retard').length
  const due = db.charges.filter((c) => c.studentId === s.id).reduce((sum, c) => sum + c.amount - c.discount, 0)
  const paid = db.payments.filter((p) => p.studentId === s.id && p.status === 'valide').reduce((sum, p) => sum + p.amount, 0)
  const periods = db.periods.filter((p) => p.schoolId === s.schoolId).sort((a, b) => b.order - a.order)
  let latestAverage: number | null = null
  for (const p of periods) {
    const card = computeReportCards(s.schoolId, s.classId, p.id).find((c) => c.studentId === s.id)
    if (card?.overall != null) {
      latestAverage = card.overall
      break
    }
  }
  return {
    studentId: s.id,
    name: `${s.lastName} ${s.postName} ${s.firstName}`,
    matricule: s.matricule,
    className: db.classes.find((c) => c.id === s.classId)?.name ?? '',
    schoolId: school.id,
    schoolName: school.name,
    organizationName: db.organizations.find((o) => o.id === school.organizationId)?.name ?? '',
    attendanceRate: att.length ? (ok / att.length) * 100 : NaN,
    absences: att.filter((a) => a.status === 'absent').length,
    lates: att.filter((a) => a.status === 'retard').length,
    due,
    paid,
    balance: due - paid,
    latestAverage,
  }
}

/**
 * Endpoint hypotheses:
 *  GET /guardian/children                 GET /guardian/children/{studentId}
 */
export const parentService = {
  children: (guardianId: string) =>
    run(
      () => apiClient.get<ChildSummary[]>('/guardian/children'),
      () => linkedStudentIds(guardianId).map(summary),
    ),

  child: (guardianId: string, studentId: string) =>
    run(
      () => apiClient.get<ChildDetail>(`/guardian/children/${studentId}`),
      (): ChildDetail => {
        if (!linkedStudentIds(guardianId).includes(studentId)) throw new Error("Cet élève n'est pas associé à votre compte.")
        const db = demoDb()
        const s = db.students.find((x) => x.id === studentId)!
        const base = summary(studentId)
        return {
          ...base,
          attendance: db.studentAttendance.filter((a) => a.studentId === studentId && a.sessionId === 'journee').sort((a, b) => b.date.localeCompare(a.date)),
          payments: db.payments
            .filter((p) => p.studentId === studentId && p.status === 'valide')
            .map((p) => ({ ...p, feeLabel: db.fees.find((f) => f.id === db.charges.find((c) => c.id === p.chargeId)?.feeId)?.label ?? '' }))
            .sort((a, b) => b.date.localeCompare(a.date)),
          charges: db.charges
            .filter((c) => c.studentId === studentId)
            .map((c) => ({ label: db.fees.find((f) => f.id === c.feeId)?.label ?? '', due: c.amount - c.discount, paid: db.payments.filter((p) => p.chargeId === c.id && p.status === 'valide').reduce((sum, p) => sum + p.amount, 0) })),
          reportCards: db.periods
            .filter((p) => p.schoolId === s.schoolId)
            .sort((a, b) => a.order - b.order)
            .map((p) => ({ periodLabel: p.label, card: computeReportCards(s.schoolId, s.classId, p.id).find((c) => c.studentId === studentId) ?? null })),
          announcements: db.announcements.filter((a) => a.schoolId === s.schoolId && (a.audience === 'tous' || a.audience === 'parents')).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)),
        }
      },
    ),
}
