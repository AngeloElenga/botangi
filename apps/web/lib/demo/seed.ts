/**
 * DEMO DATA — fictitious, isolated from any production data.
 * Generated deterministically in memory. Never sent to the Laravel API.
 * Amounts, periods and staff functions are illustrative and configurable
 * per establishment; they do not represent official national rules.
 */
import type {
  Announcement,
  AppNotification,
  AuditLog,
  Cashbox,
  CashMovement,
  ClassRoom,
  CourseSession,
  Enrollment,
  Evaluation,
  EvaluationType,
  AcademicStructureNode,
  EstablishmentExchangeRate,
  EstablishmentProfileOption,
  Expense,
  ExpenseCategory,
  ExpenseStatus,
  Fee,
  FeeCategory,
  Grade,
  Guardian,
  GuardianLink,
  Organization,
  Period,
  Plan,
  PlatformInvoice,
  PlatformPayment,
  School,
  SchoolYear,
  SchoolYearConfiguration,
  Section,
  StaffFunction,
  StaffMember,
  StaffPresence,
  Student,
  StudentAttendance,
  StudentCharge,
  StudentPayment,
  Subject,
  Subscription,
  TeacherAssignment,
  User,
} from '@/types/domain'

function mulberry32(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const rand = mulberry32(20262027)
const pick = <T,>(list: readonly T[]) => list[Math.floor(rand() * list.length)]
const between = (min: number, max: number) => Math.floor(rand() * (max - min + 1)) + min

export const toISODate = (d: Date) => {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function lastSchoolDays(count: number, from = new Date()) {
  const days: string[] = []
  const cursor = new Date(from)
  while (days.length < count) {
    const dow = cursor.getDay()
    if (dow !== 0 && dow !== 6) days.unshift(toISODate(cursor))
    cursor.setDate(cursor.getDate() - 1)
  }
  return days
}

const addMinutes = (time: string, minutes: number) => {
  const [h, m] = time.split(':').map(Number)
  const total = h * 60 + m + minutes
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

const LAST_NAMES = ['Kalala', 'Mukendi', 'Ilunga', 'Tshibanda', 'Mbala', 'Nsimba', 'Lukusa', 'Kasongo', 'Mputu', 'Makiese', 'Lusamba', 'Ngoy', 'Banza', 'Kanku', 'Mavungu', 'Nzuzi', 'Lutete', 'Matondo', 'Bokele', 'Diakiese'] as const
const POST_NAMES = ['Mulumba', 'Kabongo', 'Ntumba', 'Mwamba', 'Kiala', 'Mayala', 'Lumbu', 'Nkongolo', 'Bakenga', 'Disasi', 'Kapinga', 'Mbuyamba'] as const
const FIRST_M = ['Christian', 'Patrick', 'Junior', 'Dieudonné', 'Glody', 'Héritier', 'Merveil', 'Exaucé', 'Josué', 'Gloire', 'Daniel', 'Samuel', 'Benjamin', 'Prince'] as const
const FIRST_F = ['Grâce', 'Merveille', 'Divine', 'Esther', 'Rachel', 'Plamedie', 'Naomie', 'Ruth', 'Sarah', 'Bénédicte', 'Chancelle', 'Prisca', 'Gédéonne', 'Emmanuella'] as const

export function buildSeed(today = new Date()) {
  const TODAY = toISODate(today)
  const DAYS = lastSchoolDays(15, today)

  /* ---------- Organizations & schools ---------- */
  const organizations: Organization[] = [
    { id: 'org-kiese', name: 'Groupe Scolaire Kiese', kind: 'groupe', ownerName: 'Thérèse Kiese Mbala', city: 'Kinshasa', phone: '+243 81 000 1001', email: 'direction@kiese.cd', status: 'active', createdAt: '2025-06-12' },
    { id: 'org-lumiere', name: 'Complexe Scolaire La Lumière', kind: 'independant', ownerName: 'Pasteur Daniel Ngoy', city: 'Lubumbashi', phone: '+243 99 000 2002', email: 'contact@lumiere.cd', status: 'active', createdAt: '2025-09-01' },
  ]

  const establishmentProfileOptions: EstablishmentProfileOption[] = [
    ...[
      'Maternelle',
      'Primaire',
      'Secondaire général',
      'Secondaire technique et professionnel (ITM, ITI, ITP...)',
      'Institut technique médical (ITM)',
      'Secondaire général, technique et professionnel',
      'Maternelle et primaire',
      'Primaire et secondaire',
      'Maternelle, primaire et secondaire',
      'Centre de formation professionnelle',
      'Établissement d’enseignement supérieur et universitaire (ISTM, ISP, Université...)',
      'Autre',
    ].map((label, index) => ({ id: `profile-type-${index + 1}`, organizationId: null, organizationName: null, field: 'school_type' as const, label, isActive: true })),
    ...['Public', 'Public - Conventionné', 'Privé', 'Conventionné', 'Confessionnel', 'Communautaire', 'Autre'].map((label, index) => ({ id: `profile-status-${index + 1}`, organizationId: null, organizationName: null, field: 'administrative_status' as const, label, isActive: true })),
  ]

  const schools: School[] = [
    { id: 'sch-k1', organizationId: 'org-kiese', name: 'Groupe Scolaire Kiese 1', shortName: 'Kiese 1', code: 'GSK1', kind: 'primaire', city: 'Kinshasa', commune: 'Ngaliema', address: 'Av. de la Paix 12, Ngaliema', phone: '+243 81 000 1101', directorName: 'Albert Lukusa', status: 'active', createdAt: '2025-06-12' },
    { id: 'sch-k2', organizationId: 'org-kiese', name: 'Groupe Scolaire Kiese 2', shortName: 'Kiese 2', code: 'GSK2', kind: 'secondaire', city: 'Kinshasa', commune: 'Lemba', address: 'Av. Université 45, Lemba', phone: '+243 81 000 1102', directorName: 'Monique Banza', status: 'active', createdAt: '2025-06-12' },
    { id: 'sch-k3', organizationId: 'org-kiese', name: 'Groupe Scolaire Kiese 3', shortName: 'Kiese 3', code: 'GSK3', kind: 'complexe', city: 'Kinshasa', commune: 'Masina', address: 'Bd Lumumba 210, Masina', phone: '+243 81 000 1103', directorName: 'Joseph Mavungu', status: 'active', createdAt: '2025-08-20' },
    { id: 'sch-itm', organizationId: 'org-kiese', name: 'Institut Technique Médical Kiese', shortName: 'ITM Kiese', code: 'ITMK', kind: 'itm', city: 'Kinshasa', commune: 'Kintambo', address: 'Av. Kasa-Vubu 8, Kintambo', phone: '+243 81 000 1104', directorName: 'Dr Pauline Nzuzi', status: 'active', createdAt: '2025-08-20' },
    { id: 'sch-lum', organizationId: 'org-lumiere', name: 'Complexe Scolaire La Lumière', shortName: 'La Lumière', code: 'CSLL', kind: 'primaire', city: 'Lubumbashi', commune: 'Kampemba', address: 'Av. Kasaï 33, Kampemba', phone: '+243 99 000 2101', directorName: 'Sylvie Kanku', status: 'active', createdAt: '2025-09-01' },
  ]

  const exchangeRates: EstablishmentExchangeRate[] = schools.map((school, index) => ({
    id: `rate-${school.id}`,
    schoolId: school.id,
    effectiveDate: TODAY,
    cdfPerUsd: 2750 + index * 50,
    recordedBy: 'Direction de l’établissement',
  }))

  /* ---------- Years, periods, sections, classes ---------- */
  const years: SchoolYear[] = []
  const periods: Period[] = []
  const sections: Section[] = []
  const classes: ClassRoom[] = []
  const subjects: Subject[] = []
  const evaluationTypes: EvaluationType[] = []

  const CLASS_PLAN: Record<string, { section: string; names: string[] }[]> = {
    'sch-k1': [{ section: 'Primaire', names: ['1re primaire A', '2e primaire A', '3e primaire A', '4e primaire A', '5e primaire A', '6e primaire A'] }],
    'sch-k2': [
      { section: "Éducation de base", names: ['7e EB A', '8e EB A'] },
      { section: 'Humanités', names: ['1re humanités A', '2e humanités A'] },
    ],
    'sch-k3': [
      { section: 'Primaire', names: ['3e primaire A', '6e primaire A'] },
      { section: "Éducation de base", names: ['7e EB A', '8e EB A'] },
    ],
    // ITM: only the four levels confirmed in the specification. No option invented.
    'sch-itm': [{ section: 'Humanités (ITM)', names: ['1re humanités', '2e humanités', '3e humanités', '4e humanités'] }],
    'sch-lum': [{ section: 'Primaire', names: ['1re primaire', '3e primaire', '5e primaire'] }],
  }

  const GENERIC_SUBJECTS = ['Français', 'Mathématiques', 'Sciences', 'Histoire', 'Géographie', 'Éducation civique et morale']

  for (const school of schools) {
    years.push({ id: `${school.id}-y2526`, schoolId: school.id, label: '2025-2026', startDate: '2025-09-01', endDate: '2026-07-02', status: 'cloturee' })
    years.push({ id: `${school.id}-y2627`, schoolId: school.id, label: '2026-2027', startDate: '2026-09-01', endDate: '2027-07-02', status: 'en_cours' })
    const periodLabels = ['1re période', '2e période', 'Examen 1er semestre', '3e période', '4e période', 'Examen 2e semestre']
    periodLabels.forEach((label, i) =>
      periods.push({ id: `${school.id}-p${i + 1}`, schoolId: school.id, yearId: `${school.id}-y2627`, label, order: i + 1, status: i === 0 ? 'cloturee' : 'ouverte' }),
    )
    CLASS_PLAN[school.id].forEach((group, gi) => {
      const sectionId = `${school.id}-s${gi + 1}`
      sections.push({ id: sectionId, schoolId: school.id, label: group.section })
      group.names.forEach((name, ci) => {
        classes.push({ id: `${school.id}-c${gi + 1}${ci + 1}`, schoolId: school.id, sectionId, name, level: name.split(' ')[0], capacity: 40 })
      })
    })
    if (school.kind !== 'itm') {
      GENERIC_SUBJECTS.forEach((name, i) => subjects.push({ id: `${school.id}-sub${i + 1}`, schoolId: school.id, name, code: name.slice(0, 3).toUpperCase() }))
      evaluationTypes.push(
        { id: `${school.id}-et1`, schoolId: school.id, label: 'Interrogation' },
        { id: `${school.id}-et2`, schoolId: school.id, label: 'Devoir' },
        { id: `${school.id}-et3`, schoolId: school.id, label: 'Examen' },
      )
    }
  }

  /* ---------- Staff ---------- */
  const staffFunctions: StaffFunction[] = []
  const staff: StaffMember[] = []
  const assignments: TeacherAssignment[] = []

  for (const school of schools) {
    const fns: [string, StaffFunction['category']][] = [
      ['Directeur', 'autorite'],
      ...(school.kind === 'primaire' ? [] : ([['Préfet', 'autorite']] as [string, StaffFunction['category']][])),
      ['Directeur des études', 'autorite'],
      ['Secrétaire', 'administratif'],
      ['Comptable', 'administratif'],
      ['Surveillant', 'appui'],
      ['Enseignant', 'enseignant'],
      ['Agent d’entretien', 'appui'],
    ]
    fns.forEach(([label, category], i) => staffFunctions.push({ id: `${school.id}-f${i + 1}`, schoolId: school.id, label, category }))
    const schoolFns = staffFunctions.filter((f) => f.schoolId === school.id)
    const teacherFn = schoolFns.find((f) => f.category === 'enseignant')!
    let n = 1
    const makeStaff = (functionId: string, start = '07:30', end = '14:30') => {
      const gender = rand() > 0.5 ? 'M' : 'F'
      const member: StaffMember = {
        id: `${school.id}-st${n}`,
        schoolId: school.id,
        matricule: `${school.code}-P${String(n).padStart(3, '0')}`,
        firstName: gender === 'M' ? pick(FIRST_M) : pick(FIRST_F),
        lastName: `${pick(LAST_NAMES)} ${pick(POST_NAMES)}`,
        gender,
        functionId,
        phone: `+243 8${between(1, 9)} ${between(100, 999)} ${between(1000, 9999)}`,
        status: 'actif',
        scheduledStart: start,
        scheduledEnd: end,
        hiredAt: `20${between(12, 25)}-09-01`,
      }
      n++
      staff.push(member)
      return member
    }
    schoolFns.filter((f) => f.category !== 'enseignant').forEach((f) => makeStaff(f.id, f.category === 'appui' ? '06:45' : '07:30', '15:00'))
    const schoolClasses = classes.filter((c) => c.schoolId === school.id)
    const teachers = Array.from({ length: schoolClasses.length + 1 }, () => makeStaff(teacherFn.id, '07:30', '13:00'))
    const schoolSubjects = subjects.filter((s) => s.schoolId === school.id)
    schoolClasses.forEach((c, ci) => {
      c.titularId = teachers[ci].id
      schoolSubjects.forEach((s, si) => {
        assignments.push({ id: `${c.id}-${s.id}`, staffId: teachers[(ci + si) % teachers.length].id, classId: c.id, subjectId: s.id })
      })
    })
  }

  /* ---------- Students, guardians, enrollments ---------- */
  const students: Student[] = []
  const guardians: Guardian[] = []
  const guardianLinks: GuardianLink[] = []
  const enrollments: Enrollment[] = []

  // Demo global parent with children in 3 schools across 2 organizations
  guardians.push({ id: 'g-demo', userId: 'u-parent', fullName: 'Jean-Pierre Mukendi Kabongo', phone: '+243 81 222 3344', email: 'parent@botangi.cd', profession: 'Ingénieur', address: 'Av. Kalembe 4, Ngaliema, Kinshasa' })

  let studentCounter = 0
  for (const school of schools) {
    const schoolClasses = classes.filter((c) => c.schoolId === school.id)
    let seq = 1
    for (const c of schoolClasses) {
      const size = between(10, 14)
      for (let i = 0; i < size; i++) {
        studentCounter++
        const gender = rand() > 0.5 ? 'M' : 'F'
        const lastName = pick(LAST_NAMES)
        const id = `stu-${studentCounter}`
        const age = 6 + schoolClasses.indexOf(c) + (school.kind === 'primaire' ? 0 : 6)
        const student: Student = {
          id,
          schoolId: school.id,
          matricule: `${school.code}-26-${String(seq).padStart(4, '0')}`,
          lastName,
          postName: pick(POST_NAMES),
          firstName: gender === 'M' ? pick(FIRST_M) : pick(FIRST_F),
          gender,
          birthDate: `${2026 - age}-${String(between(1, 12)).padStart(2, '0')}-${String(between(1, 28)).padStart(2, '0')}`,
          birthPlace: school.city,
          address: `Av. ${pick(LAST_NAMES)} ${between(1, 120)}, ${school.commune}`,
          classId: c.id,
          status: rand() > 0.97 ? 'suspendu' : 'actif',
          guardianIds: [],
          enrolledAt: '2026-09-0' + between(1, 9),
        }
        seq++
        const gid = `g-${studentCounter}`
        guardians.push({
          id: gid,
          fullName: `${rand() > 0.5 ? pick(FIRST_M) : pick(FIRST_F)} ${lastName} ${pick(POST_NAMES)}`,
          phone: `+243 8${between(1, 9)} ${between(100, 999)} ${between(1000, 9999)}`,
          profession: pick(['Commerçant(e)', 'Enseignant(e)', 'Infirmier(ère)', 'Fonctionnaire', 'Chauffeur', 'Entrepreneur(e)']),
          address: student.address,
        })
        student.guardianIds.push(gid)
        guardianLinks.push({ guardianId: gid, studentId: id, relation: pick(['pere', 'mere', 'tuteur'] as const), isPrimary: true })
        students.push(student)
        enrollments.push({ id: `enr-${id}`, studentId: id, schoolId: school.id, classId: c.id, yearId: `${school.id}-y2627`, type: rand() > 0.3 ? 'reinscription' : 'inscription', date: student.enrolledAt })
      }
    }
  }

  // Attach demo parent's children explicitly
  const demoChildren = [
    { schoolId: 'sch-k1', classIndex: 3, firstName: 'Grâce', gender: 'F' as const },
    { schoolId: 'sch-k2', classIndex: 2, firstName: 'Exaucé', gender: 'M' as const },
    { schoolId: 'sch-lum', classIndex: 0, firstName: 'Divine', gender: 'F' as const },
  ]
  for (const child of demoChildren) {
    const c = classes.filter((x) => x.schoolId === child.schoolId)[child.classIndex]
    const target = students.find((s) => s.classId === c.id)!
    target.firstName = child.firstName
    target.gender = child.gender
    target.lastName = 'Mukendi'
    target.postName = 'Kabongo'
    target.status = 'actif'
    target.guardianIds.unshift('g-demo')
    guardianLinks.push({ guardianId: 'g-demo', studentId: target.id, relation: 'pere', isPrimary: true })
  }

  /* ---------- Attendance ---------- */
  const studentAttendance: StudentAttendance[] = []
  const staffPresence: StaffPresence[] = []
  const courseSessions: CourseSession[] = []
  let attCounter = 0

  for (const day of DAYS) {
    const isToday = day === TODAY
    for (const s of students) {
      // Today: only part of the classes have done the roll call already
      if (isToday && !s.classId.endsWith('1') && !s.classId.endsWith('2')) continue
      const r = rand()
      const status = r < 0.88 ? 'present' : r < 0.93 ? 'retard' : r < 0.99 ? 'absent' : 'depart_anticipe'
      const justification = status === 'absent' ? pick(['aucune', 'en_attente', 'acceptee', 'acceptee', 'rejetee'] as const) : status === 'retard' && rand() > 0.6 ? 'en_attente' : 'aucune'
      studentAttendance.push({
        id: `att-${++attCounter}`,
        schoolId: s.schoolId,
        studentId: s.id,
        classId: s.classId,
        date: day,
        sessionId: 'journee',
        status,
        justification,
        reason: justification !== 'aucune' ? pick(['Maladie', 'Raison familiale', 'Problème de transport', 'Rendez-vous médical']) : undefined,
        recordedBy: 'Surveillant',
        recordedAt: `${day}T07:${between(40, 59)}:00`,
      })
    }
    for (const m of staff) {
      const r = rand()
      const status = r < 0.8 ? 'present' : r < 0.9 ? 'retard' : r < 0.95 ? 'absent' : r < 0.98 ? 'permission' : 'conge'
      const arrival = status === 'present' ? addMinutes(m.scheduledStart, -between(0, 15)) : status === 'retard' ? addMinutes(m.scheduledStart, between(10, 55)) : undefined
      staffPresence.push({
        id: `sp-${m.id}-${day}`,
        schoolId: m.schoolId,
        staffId: m.id,
        date: day,
        arrival,
        departure: arrival && !isToday ? addMinutes(m.scheduledEnd, between(-20, 30)) : undefined,
        status,
        justification: status === 'absent' ? pick(['aucune', 'en_attente', 'acceptee'] as const) : status === 'permission' || status === 'conge' ? 'acceptee' : 'aucune',
        reason: status === 'permission' ? 'Permission accordée par la direction' : status === 'conge' ? 'Congé' : undefined,
        method: 'manuel',
        recordedBy: 'Secrétariat',
      })
    }
  }

  // Course sessions for the last 5 days: teacher presence AT the course
  const slots = [['07:30', '08:20'], ['08:20', '09:10'], ['09:30', '10:20'], ['10:20', '11:10'], ['11:10', '12:00']]
  for (const day of DAYS.slice(-5)) {
    for (const c of classes) {
      const classAssignments = assignments.filter((a) => a.classId === c.id)
      slots.forEach(([start, end], i) => {
        const a = classAssignments[i % Math.max(classAssignments.length, 1)]
        if (!a) return
        const presence = staffPresence.find((p) => p.staffId === a.staffId && p.date === day)
        const inSchool = presence && (presence.status === 'present' || presence.status === 'retard')
        let teacherStatus: CourseSession['teacherStatus'] = 'tenue'
        if (!inSchool) teacherStatus = 'absent'
        else if (rand() > 0.93) teacherStatus = 'absent' // present in school but absent from the course
        else if (rand() > 0.9) teacherStatus = 'retard'
        if (day === TODAY && i > 2) teacherStatus = 'non_renseignee'
        courseSessions.push({ id: `cs-${c.id}-${day}-${i}`, schoolId: c.schoolId, staffId: a.staffId, classId: c.id, subjectId: a.subjectId, date: day, start, end, teacherStatus })
      })
    }
  }

  /* ---------- Evaluations & grades ---------- */
  const evaluations: Evaluation[] = []
  const grades: Grade[] = []
  for (const c of classes) {
    const schoolSubjects = subjects.filter((s) => s.schoolId === c.schoolId)
    const classStudents = students.filter((s) => s.classId === c.id)
    for (const sub of schoolSubjects) {
      const defs = [
        { period: 'p1', type: 'et1', label: 'Interrogation 1', max: 10, status: 'validee' as const },
        { period: 'p1', type: 'et2', label: 'Devoir 1', max: 20, status: 'validee' as const },
        { period: 'p2', type: 'et1', label: 'Interrogation 1', max: 10, status: 'brouillon' as const },
      ]
      defs.forEach((d, i) => {
        const id = `ev-${c.id}-${sub.id}-${i}`
        evaluations.push({ id, schoolId: c.schoolId, classId: c.id, subjectId: sub.id, periodId: `${c.schoolId}-${d.period}`, typeId: `${c.schoolId}-${d.type}`, label: d.label, maxScore: d.max, date: DAYS[i * 4], status: d.status })
        for (const s of classStudents) {
          const ratio = Math.min(1, Math.max(0.2, 0.35 + rand() * 0.6))
          grades.push({ evaluationId: id, studentId: s.id, score: d.status === 'brouillon' && rand() > 0.5 ? null : Math.round(d.max * ratio * 2) / 2 })
        }
      })
    }
  }

  /* ---------- School finance ---------- */
  const feeCategories: FeeCategory[] = []
  const fees: Fee[] = []
  const charges: StudentCharge[] = []
  const payments: StudentPayment[] = []
  const cashboxes: Cashbox[] = []
  const cashMovements: CashMovement[] = []
  const expenseCategories: ExpenseCategory[] = []
  const expenses: Expense[] = []

  for (const school of schools) {
    const yid = `${school.id}-y2627`
    feeCategories.push(
      { id: `${school.id}-fc1`, schoolId: school.id, label: 'Inscription' },
      { id: `${school.id}-fc2`, schoolId: school.id, label: 'Frais scolaires' },
      { id: `${school.id}-fc3`, schoolId: school.id, label: 'Frais connexes' },
    )
    const base = school.kind === 'itm' ? 120 : school.kind === 'secondaire' ? 95 : 75
    fees.push(
      { id: `${school.id}-fee1`, schoolId: school.id, categoryId: `${school.id}-fc1`, label: 'Frais d’inscription', amount: 20, currency: 'USD', classIds: 'all', periodLabel: 'Annuel', yearId: yid },
      { id: `${school.id}-fee2`, schoolId: school.id, categoryId: `${school.id}-fc2`, label: 'Frais scolaires — 1er trimestre', amount: base, currency: 'USD', classIds: 'all', periodLabel: '1er trimestre', yearId: yid },
      { id: `${school.id}-fee3`, schoolId: school.id, categoryId: `${school.id}-fc3`, label: 'Bulletin et carte d’élève', amount: 10, currency: 'USD', classIds: 'all', periodLabel: 'Annuel', yearId: yid },
    )
    cashboxes.push(
      { id: `${school.id}-cb1`, schoolId: school.id, name: 'Caisse principale', channel: 'especes', currency: 'USD', status: 'ouverte', openingBalance: 150, openedAt: `${TODAY}T07:15:00` },
      { id: `${school.id}-cb2`, schoolId: school.id, name: 'Compte bancaire', channel: 'banque', currency: 'USD', status: 'ouverte', openingBalance: 2400, openedAt: `${DAYS[0]}T08:00:00` },
      { id: `${school.id}-cb3`, schoolId: school.id, name: 'Mobile Money', channel: 'mobile_money', currency: 'USD', status: 'ouverte', openingBalance: 0, openedAt: `${DAYS[0]}T08:00:00` },
      { id: `${school.id}-cb4`, schoolId: school.id, name: 'Caisse CDF', channel: 'especes', currency: 'CDF', status: 'ouverte', openingBalance: 0, openedAt: `${TODAY}T07:15:00` },
      { id: `${school.id}-cb5`, schoolId: school.id, name: 'Compte bancaire CDF', channel: 'banque', currency: 'CDF', status: 'ouverte', openingBalance: 0, openedAt: `${DAYS[0]}T08:00:00` },
      { id: `${school.id}-cb6`, schoolId: school.id, name: 'Mobile Money CDF', channel: 'mobile_money', currency: 'CDF', status: 'ouverte', openingBalance: 0, openedAt: `${DAYS[0]}T08:00:00` },
    )
    cashMovements.push(
      { id: `${school.id}-mv-open`, schoolId: school.id, cashboxId: `${school.id}-cb1`, direction: 'entree', amount: 150, label: 'Fonds d’ouverture', source: 'ouverture', date: `${TODAY}T07:15:00`, actor: 'Comptable', status: 'valide' },
    )

    let receipt = 1
    const schoolStudents = students.filter((s) => s.schoolId === school.id)
    for (const s of schoolStudents) {
      for (const fee of fees.filter((f) => f.schoolId === school.id)) {
        const discount = fee.id.endsWith('fee2') && rand() > 0.9 ? Math.round(fee.amount * 0.1) : 0
        const chargeId = `ch-${s.id}-${fee.id}`
        charges.push({ id: chargeId, schoolId: school.id, studentId: s.id, feeId: fee.id, amount: fee.amount, discount, currency: 'USD' })
        const due = fee.amount - discount
        const r = rand()
        const paid = fee.id.endsWith('fee2') ? (r < 0.55 ? due : r < 0.85 ? Math.round(due * (0.3 + rand() * 0.4)) : 0) : r < 0.9 ? due : 0
        if (paid > 0) {
          const channel = pick(['especes', 'especes', 'especes', 'mobile_money', 'banque'] as const)
          const cashboxId = channel === 'especes' ? `${school.id}-cb1` : channel === 'banque' ? `${school.id}-cb2` : `${school.id}-cb3`
          const day = pick(DAYS)
          const pid = `pay-${s.id}-${fee.id}`
          payments.push({ id: pid, schoolId: school.id, studentId: s.id, chargeId, amount: paid, currency: 'USD', channel, cashboxId, reference: channel === 'mobile_money' ? `MP${between(100000, 999999)}` : undefined, receiptNo: `${school.code}-R${String(receipt++).padStart(5, '0')}`, date: `${day}T${String(between(8, 14)).padStart(2, '0')}:${String(between(0, 59)).padStart(2, '0')}:00`, recordedBy: 'Comptable', status: 'valide' })
          cashMovements.push({ id: `mv-${pid}`, schoolId: school.id, cashboxId, direction: 'entree', amount: paid, label: `Paiement ${fee.label}`, source: 'paiement_eleve', sourceRef: pid, date: `${day}T10:00:00`, actor: 'Comptable', status: 'valide' })
        }
      }
    }

    const cats = [
      ['Fournitures et matériel didactique', 400],
      ['Entretien et réparations', 300],
      ['Eau et électricité', 250],
      ['Transport et missions', 150],
      ['Communication', 80],
    ] as const
    cats.forEach(([label, budget], i) => expenseCategories.push({ id: `${school.id}-ec${i + 1}`, schoolId: school.id, label, monthlyBudget: budget }))
    const expenseSamples = [
      ['Achat de craies et marqueurs', 'Papeterie Matonge', 85],
      ['Réparation de la toiture bloc B', 'Ets Kanku Construction', 640],
      ['Facture SNEL — novembre', 'SNEL', 180],
      ['Facture REGIDESO — novembre', 'REGIDESO', 60],
      ['Rames de papier pour examens', 'Papeterie Matonge', 120],
      ['Carburant groupe électrogène', 'Station Engen', 95],
      ['Crédit téléphonique administration', 'Vodacom', 40],
      ['Peinture des salles de classe', 'Ets Lutete', 310],
    ] as const
    const statuses: ExpenseStatus[] = ['payee', 'payee', 'approuvee', 'en_attente', 'partiellement_payee', 'en_attente', 'brouillon', 'rejetee']
    expenseSamples.forEach(([description, beneficiary, amount], i) => {
      const status = statuses[i]
      const paidAmount = status === 'payee' ? amount : status === 'partiellement_payee' ? Math.round(amount / 2) : 0
      const date = DAYS[Math.min(DAYS.length - 1, i * 2)]
      const history: Expense['history'] = [{ at: `${date}T09:00:00`, actor: 'Comptable', action: 'Création' }]
      if (status !== 'brouillon') history.push({ at: `${date}T09:05:00`, actor: 'Comptable', action: 'Soumission pour approbation' })
      if (['approuvee', 'payee', 'partiellement_payee'].includes(status)) history.push({ at: `${date}T11:30:00`, actor: 'Directeur', action: 'Approbation' })
      if (status === 'rejetee') history.push({ at: `${date}T11:30:00`, actor: 'Directeur', action: 'Rejet', note: 'Devis comparatif manquant' })
      if (paidAmount > 0) history.push({ at: `${date}T14:00:00`, actor: 'Comptable', action: status === 'payee' ? 'Paiement complet' : 'Paiement partiel', note: `${paidAmount} USD` })
      const expense: Expense = { id: `${school.id}-exp${i + 1}`, schoolId: school.id, reference: `DEP-${school.code}-${String(i + 1).padStart(4, '0')}`, categoryId: `${school.id}-ec${(i % cats.length) + 1}`, description, beneficiary, amount, currency: 'USD', date, status, paidAmount, attachmentName: i % 3 === 0 ? 'facture.pdf' : undefined, history }
      expenses.push(expense)
      if (paidAmount > 0) {
        cashMovements.push({ id: `mv-${expense.id}`, schoolId: school.id, cashboxId: amount > 200 ? `${school.id}-cb2` : `${school.id}-cb1`, direction: 'sortie', amount: paidAmount, label: description, source: 'depense', sourceRef: expense.id, date: `${date}T14:00:00`, actor: 'Comptable', status: 'valide' })
      }
    })
  }

  /* ---------- BOTANGI subscriptions (platform) ---------- */
  const plans: Plan[] = [
    { id: 'plan-essentiel', name: 'Essentiel', monthlyPrice: 49, currency: 'USD', studentLimit: 300, features: ['Élèves et inscriptions', 'Présences', 'Recettes scolaires'] },
    { id: 'plan-standard', name: 'Standard', monthlyPrice: 99, currency: 'USD', studentLimit: 800, features: ['Tout Essentiel', 'Pédagogie et bulletins', 'Dépenses et caisse', 'Espace parent'] },
    { id: 'plan-premium', name: 'Premium', monthlyPrice: 179, currency: 'USD', studentLimit: null, features: ['Tout Standard', 'Rapports avancés', 'Support prioritaire'] },
  ]
  const subscriptions: Subscription[] = [
    { id: 'sub-k1', schoolId: 'sch-k1', planId: 'plan-standard', status: 'actif', startDate: '2026-09-01', endDate: '2027-08-31' },
    { id: 'sub-k2', schoolId: 'sch-k2', planId: 'plan-standard', status: 'actif', startDate: '2026-09-01', endDate: '2027-08-31' },
    { id: 'sub-k3', schoolId: 'sch-k3', planId: 'plan-essentiel', status: 'actif', startDate: '2026-09-01', endDate: '2027-08-31' },
    { id: 'sub-itm', schoolId: 'sch-itm', planId: 'plan-premium', status: 'essai', startDate: '2026-11-15', endDate: '2026-12-31' },
    { id: 'sub-lum', schoolId: 'sch-lum', planId: 'plan-essentiel', status: 'actif', startDate: '2026-09-01', endDate: '2027-08-31' },
  ]
  const platformInvoices: PlatformInvoice[] = []
  const months = [['Octobre 2026', '2026-10-01', '2026-10-15'], ['Novembre 2026', '2026-11-01', '2026-11-15'], ['Décembre 2026', '2026-12-01', '2026-12-15']] as const
  let inv = 1
  for (const sub of subscriptions) {
    const plan = plans.find((p) => p.id === sub.planId)!
    const school = schools.find((s) => s.id === sub.schoolId)!
    months.forEach(([label, issued, due], i) => {
      if (sub.status === 'essai') return
      const paidAmount = i < 2 ? plan.monthlyPrice : 0
      platformInvoices.push({ id: `inv-${inv}`, number: `BTG-2026-${String(inv).padStart(4, '0')}`, organizationId: school.organizationId, schoolId: school.id, periodLabel: label, amount: plan.monthlyPrice, paidAmount, currency: 'USD', issuedAt: issued, dueDate: due, status: paidAmount >= plan.monthlyPrice ? 'payee' : new Date(due) < today ? 'en_retard' : 'emise' })
      inv++
    })
  }
  const platformPayments: PlatformPayment[] = [
    { id: 'pp-1', organizationId: 'org-kiese', amount: 247, currency: 'USD', method: 'virement', reference: 'VIR-RAWBANK-88213', date: '2026-10-12', allocations: platformInvoices.filter((i) => i.organizationId === 'org-kiese' && i.periodLabel === 'Octobre 2026').map((i) => ({ invoiceId: i.id, amount: i.amount })) },
    { id: 'pp-2', organizationId: 'org-kiese', amount: 247, currency: 'USD', method: 'mobile_money', reference: 'MP-772190', date: '2026-11-14', allocations: platformInvoices.filter((i) => i.organizationId === 'org-kiese' && i.periodLabel === 'Novembre 2026').map((i) => ({ invoiceId: i.id, amount: i.amount })) },
    { id: 'pp-3', organizationId: 'org-lumiere', amount: 98, currency: 'USD', method: 'mobile_money', reference: 'MP-110922', date: '2026-11-10', allocations: platformInvoices.filter((i) => i.organizationId === 'org-lumiere' && i.paidAmount > 0).map((i) => ({ invoiceId: i.id, amount: i.amount })) },
  ]

  /* ---------- Communication & audit ---------- */
  const announcements: Announcement[] = schools.flatMap((s) => [
    { id: `${s.id}-an1`, schoolId: s.id, title: 'Réunion des parents — 1er trimestre', body: 'Les parents sont invités à la réunion trimestrielle le samedi à 9h00 dans la grande salle.', audience: 'parents' as const, channels: ['in_app' as const], publishedAt: `${DAYS[10]}T10:00:00`, author: 'Direction' },
    { id: `${s.id}-an2`, schoolId: s.id, title: 'Calendrier des examens du 1er semestre', body: 'Le calendrier détaillé des examens est disponible auprès du secrétariat et sur BOTANGI.', audience: 'tous' as const, channels: ['in_app' as const], publishedAt: `${DAYS[13]}T08:30:00`, author: 'Direction des études' },
    { id: `${s.id}-an3`, schoolId: s.id, title: 'Conseil pédagogique', body: 'Tous les enseignants sont attendus vendredi à 13h30 pour le conseil pédagogique.', audience: 'enseignants' as const, channels: ['in_app' as const], publishedAt: `${DAYS[12]}T12:00:00`, author: 'Direction des études' },
  ])

  const notifications: AppNotification[] = [
    { id: 'n1', title: 'Absences répétées', body: '3 élèves dépassent le seuil d’absences non justifiées cette semaine.', kind: 'absence', createdAt: `${TODAY}T08:10:00`, read: false, href: '/school/attendance?tab=alertes' },
    { id: 'n2', title: 'Dépense en attente d’approbation', body: 'Réparation de la toiture bloc B — 640 USD.', kind: 'finance', createdAt: `${DAYS[13]}T11:00:00`, read: false, href: '/school/expenses' },
    { id: 'n3', title: 'Justifications à traiter', body: 'Plusieurs justifications d’absence sont en attente de validation.', kind: 'absence', createdAt: `${DAYS[13]}T09:20:00`, read: false, href: '/school/attendance?tab=justifications' },
    { id: 'n4', title: 'Facture BOTANGI émise', body: 'La facture de décembre 2026 est disponible.', kind: 'systeme', createdAt: '2026-12-01T08:00:00', read: true, href: '/organization/billing' },
  ]

  const auditLogs: AuditLog[] = [
    { id: 'a1', at: `${TODAY}T07:58:00`, actor: 'Surveillant — Kiese 1', action: 'Appel enregistré', target: '1re primaire A', context: 'Kiese 1' },
    { id: 'a2', at: `${DAYS[13]}T11:30:00`, actor: 'Directeur — Kiese 2', action: 'Dépense approuvée', target: 'DEP-GSK2-0003', context: 'Kiese 2' },
    { id: 'a3', at: `${DAYS[13]}T10:05:00`, actor: 'Comptable — Kiese 2', action: 'Paiement annulé', target: 'GSK2-R00042', context: 'Kiese 2' },
    { id: 'a4', at: `${DAYS[12]}T15:40:00`, actor: 'Super administrateur', action: 'Abonnement modifié', target: 'ITM Kiese → Premium (essai)', context: 'Plateforme' },
    { id: 'a5', at: `${DAYS[11]}T09:12:00`, actor: 'Propriétaire — Groupe Kiese', action: 'Responsable désigné', target: 'Directeur ITM Kiese', context: 'Groupe Scolaire Kiese' },
  ]

  /* ---------- Users ---------- */
  const users: User[] = [
    { id: 'u-admin', name: 'Admin BOTANGI', email: 'admin@botangi.cd', memberships: [{ scope: 'platform', scopeId: null, roleId: 'super_admin' }], status: 'actif', lastLoginAt: `${TODAY}T07:00:00` },
    { id: 'u-owner', name: 'Thérèse Kiese Mbala', email: 'proprietaire@kiese.cd', memberships: [{ scope: 'organization', scopeId: 'org-kiese', roleId: 'org_owner' }], status: 'actif', lastLoginAt: `${DAYS[13]}T18:00:00` },
    { id: 'u-dir-k1', name: 'Albert Lukusa', email: 'directeur.k1@kiese.cd', memberships: [{ scope: 'school', scopeId: 'sch-k1', roleId: 'director' }], status: 'actif' },
    { id: 'u-compta-k2', name: 'Prisca Ilunga', email: 'comptable.k2@kiese.cd', memberships: [{ scope: 'school', scopeId: 'sch-k2', roleId: 'accountant' }], status: 'actif' },
    { id: 'u-teacher-k1', name: 'Samuel Mbala', email: 'enseignant.k1@kiese.cd', memberships: [{ scope: 'school', scopeId: 'sch-k1', roleId: 'teacher' }], status: 'actif' },
    { id: 'u-surv-itm', name: 'Ruth Nsimba', email: 'surveillant.itm@kiese.cd', memberships: [{ scope: 'school', scopeId: 'sch-itm', roleId: 'supervisor' }], status: 'actif' },
    { id: 'u-dir-lum', name: 'Sylvie Kanku', email: 'direction@lumiere.cd', memberships: [{ scope: 'organization', scopeId: 'org-lumiere', roleId: 'org_owner' }], status: 'actif' },
    { id: 'u-parent', name: 'Jean-Pierre Mukendi Kabongo', email: 'parent@botangi.cd', memberships: [{ scope: 'guardian', scopeId: 'g-demo', roleId: 'guardian' }], status: 'actif' },
  ]

  const schoolYearConfigurations: SchoolYearConfiguration[] = years.map((year) => ({
    id: year.id,
    establishmentId: year.schoolId,
    label: year.label,
    startDate: year.startDate,
    endDate: year.endDate,
    isCurrent: year.status === 'en_cours',
  }))
  const academicStructureNodes: AcademicStructureNode[] = []

  return {
    today: TODAY,
    schoolDays: DAYS,
    organizations,
    establishmentProfileOptions,
    schools,
    years,
    schoolYearConfigurations,
    academicStructureNodes,
    periods,
    sections,
    classes,
    subjects,
    evaluationTypes,
    staffFunctions,
    staff,
    assignments,
    students,
    guardians,
    guardianLinks,
    enrollments,
    studentAttendance,
    staffPresence,
    courseSessions,
    evaluations,
    grades,
    feeCategories,
    exchangeRates,
    fees,
    charges,
    payments,
    cashboxes,
    cashMovements,
    expenseCategories,
    expenses,
    plans,
    subscriptions,
    platformInvoices,
    platformPayments,
    announcements,
    notifications,
    auditLogs,
    users,
  }
}

export type DemoDatabase = ReturnType<typeof buildSeed>
