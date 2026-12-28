import { demoDb } from './db'

/** Derived KPIs computed from the demo database for one establishment */
export function schoolMetrics(schoolId: string) {
  const db = demoDb()
  const today = db.today
  const students = db.students.filter((s) => s.schoolId === schoolId)
  const activeStudents = students.filter((s) => s.status === 'actif')
  const staff = db.staff.filter((s) => s.schoolId === schoolId && s.status !== 'parti')

  const todayAtt = db.studentAttendance.filter((a) => a.schoolId === schoolId && a.date === today && a.sessionId === 'journee')
  const presentToday = todayAtt.filter((a) => a.status === 'present' || a.status === 'retard').length
  const classesTotal = db.classes.filter((c) => c.schoolId === schoolId).length
  const classesWithRoll = new Set(todayAtt.map((a) => a.classId)).size

  const staffToday = db.staffPresence.filter((p) => p.schoolId === schoolId && p.date === today)
  const staffPresent = staffToday.filter((p) => p.status === 'present' || p.status === 'retard').length

  const charges = db.charges.filter((c) => c.schoolId === schoolId)
  const expected = charges.reduce((s, c) => s + c.amount - c.discount, 0)
  const payments = db.payments.filter((p) => p.schoolId === schoolId && p.status === 'valide')
  const collected = payments.reduce((s, p) => s + p.amount, 0)

  const expenses = db.expenses.filter((e) => e.schoolId === schoolId)
  const expensesPaid = expenses.reduce((s, e) => s + e.paidAmount, 0)
  const expensesPending = expenses.filter((e) => e.status === 'en_attente')

  const cashBalance = db.cashboxes
    .filter((c) => c.schoolId === schoolId)
    .reduce((sum, box) => sum + cashboxBalance(box.id), 0)

  const pendingJustifications =
    db.studentAttendance.filter((a) => a.schoolId === schoolId && a.justification === 'en_attente').length +
    db.staffPresence.filter((p) => p.schoolId === schoolId && p.justification === 'en_attente').length

  const sessionsToday = db.courseSessions.filter((c) => c.schoolId === schoolId && c.date === today)
  const sessionsMissing = sessionsToday.filter((c) => c.teacherStatus === 'non_renseignee').length
  const sessionsTeacherAbsent = sessionsToday.filter((c) => c.teacherStatus === 'absent').length

  return {
    students: activeStudents.length,
    studentsTotal: students.length,
    girls: activeStudents.filter((s) => s.gender === 'F').length,
    staff: staff.length,
    teachers: staff.filter((s) => db.staffFunctions.find((f) => f.id === s.functionId)?.category === 'enseignant').length,
    attendanceRate: todayAtt.length ? (presentToday / todayAtt.length) * 100 : NaN,
    absentToday: todayAtt.filter((a) => a.status === 'absent').length,
    lateToday: todayAtt.filter((a) => a.status === 'retard').length,
    classesTotal,
    classesWithRoll,
    staffPresent,
    staffExpected: staffToday.length,
    staffAbsent: staffToday.filter((p) => p.status === 'absent').length,
    expected,
    collected,
    collectionRate: expected ? (collected / expected) * 100 : 0,
    outstanding: expected - collected,
    expensesPaid,
    expensesPendingCount: expensesPending.length,
    expensesPendingAmount: expensesPending.reduce((s, e) => s + e.amount, 0),
    cashBalance,
    pendingJustifications,
    sessionsToday: sessionsToday.length,
    sessionsMissing,
    sessionsTeacherAbsent,
  }
}

export function cashboxBalance(cashboxId: string) {
  const db = demoDb()
  const openingBalance = db.cashboxes.find((box) => box.id === cashboxId)?.openingBalance ?? 0
  const movementBalance = db.cashMovements
    .filter((movement) => movement.cashboxId === cashboxId && movement.status === 'valide' && movement.source !== 'ouverture')
    .reduce((sum, movement) => sum + (movement.direction === 'entree' ? movement.amount : -movement.amount), 0)

  return openingBalance + movementBalance
}

export function attendanceTrend(schoolId: string) {
  const db = demoDb()
  return db.schoolDays.map((day) => {
    const records = db.studentAttendance.filter((a) => a.schoolId === schoolId && a.date === day && a.sessionId === 'journee')
    const staffRecords = db.staffPresence.filter((p) => p.schoolId === schoolId && p.date === day)
    const ok = records.filter((a) => a.status === 'present' || a.status === 'retard').length
    const staffOk = staffRecords.filter((p) => p.status === 'present' || p.status === 'retard').length
    return {
      date: day,
      eleves: records.length ? Math.round((ok / records.length) * 1000) / 10 : null,
      personnel: staffRecords.length ? Math.round((staffOk / staffRecords.length) * 1000) / 10 : null,
    }
  })
}

export type SchoolMetrics = ReturnType<typeof schoolMetrics>
