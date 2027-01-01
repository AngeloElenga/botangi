import { apiClient } from '@/lib/api/client'
import { run } from '@/lib/api/run'
import { demoDb, demoId, nowIso } from '@/lib/demo/db'
import type { ClassRoom, Enrollment, Guardian, GuardianLink, Section, Student, StudentAttendance, StudentCharge, StudentPayment, StudentStatus } from '@/types/domain'

export interface StudentRow extends Student {
  className: string
  primaryGuardian?: string
  balance: number | null
}

interface ApiStudent {
  id: string
  establishment_id: string
  matricule: string
  numero_officiel_etat: string | null
  last_name: string
  post_name: string | null
  first_name: string
  gender: 'M' | 'F'
  birth_date: string | null
  birth_place: string | null
  address: string | null
  class_id: string | null
  class_name: string | null
  class_full_name?: string | null
  school_year_id: string | null
  status: StudentStatus
  guardian_ids: string[]
  primary_guardian: string | null
  parent_est_personnel?: boolean
  enrolled_at: string | null
  balance: number | null
}

interface ApiStudentCollection {
  data: ApiStudent[]
}

interface ApiStudentResponse {
  data: ApiStudent
}

function mapApiStudent(student: ApiStudent): Student {
  return {
    id: student.id,
    schoolId: student.establishment_id,
    matricule: student.matricule,
    officialStateId: student.numero_officiel_etat,
    lastName: student.last_name,
    postName: student.post_name ?? '',
    firstName: student.first_name,
    gender: student.gender,
    birthDate: student.birth_date ?? '',
    birthPlace: student.birth_place ?? '',
    address: student.address ?? '',
    classId: student.class_id ?? '',
    status: student.status,
    guardianIds: student.guardian_ids,
    parentIsStaff: student.parent_est_personnel ?? false,
    enrolledAt: student.enrolled_at ?? '',
  }
}

export interface ParentCandidate {
  id: string
  fullName: string
  phone: string | null
  email: string | null
  isCurrentSchoolStaff: boolean
  hasBotangiAccount: boolean
}

interface ApiParentCandidate {
  id: string
  nom_complet: string
  telephone_masque_ou_complet: string | null
  email: string | null
  est_personnel_ecole_courante: boolean
  compte_botangi_existant: boolean
}

interface ApiParentCandidateCollection { data: ApiParentCandidate[] }

interface ApiGuardian {
  id: string
  user_id: string | null
  account_status?: 'inactive' | 'pending' | 'active' | 'disabled'
  full_name: string
  phone: string
  email: string | null
  profession: string | null
  address: string | null
  relation?: GuardianLink['relation']
  is_primary?: boolean
  children?: { id: string; name: string; class_name: string }[]
}

interface ApiStudentDetailResponse {
  data: {
    student: ApiStudent
    class_name: string
    class_full_name?: string
    guardians: ApiGuardian[]
    enrollments: (ApiEnrollment & { class_name: string })[]
    attendance: ApiStudentAttendance[]
    charges: (StudentCharge & { label: string; paid: number })[]
    payments: StudentPayment[]
    balance: number | null
  }
}

interface ApiStudentAttendance {
  id: string
  school_id: string
  student_id: string
  class_id: string
  date: string
  session_id: string
  status: StudentAttendance['status']
  justification: StudentAttendance['justification']
  reason: string | null
  attachment_name: string | null
  recorded_by: string
  recorded_at: string
}

function mapApiStudentAttendance(record: ApiStudentAttendance): StudentAttendance {
  return {
    id: record.id,
    schoolId: record.school_id,
    studentId: record.student_id,
    classId: record.class_id,
    date: record.date,
    sessionId: record.session_id,
    status: record.status,
    justification: record.justification,
    reason: record.reason ?? undefined,
    attachmentName: record.attachment_name ?? undefined,
    recordedBy: record.recorded_by,
    recordedAt: record.recorded_at,
  }
}

interface ApiEnrollment {
  id: string
  student_id: string
  school_id: string
  class_id: string
  year_id: string
  type: Enrollment['type']
  is_current: boolean
  date: string
  note: string | null
  student_name?: string
  class_name?: string
  class_full_name?: string
}

interface ApiEnrollmentCollection {
  data: ApiEnrollment[]
}

interface ApiGuardianCollection {
  data: ApiGuardian[]
}

function mapApiGuardian(guardian: ApiGuardian): Guardian {
  return {
    id: guardian.id,
    userId: guardian.user_id ?? undefined,
    fullName: guardian.full_name,
    phone: guardian.phone,
    email: guardian.email ?? undefined,
    profession: guardian.profession ?? undefined,
    address: guardian.address ?? '',
  }
}

function mapApiEnrollment(enrollment: ApiEnrollment): Enrollment & { className: string; studentName?: string } {
  return {
    id: enrollment.id,
    studentId: enrollment.student_id,
    schoolId: enrollment.school_id,
    classId: enrollment.class_id,
    yearId: enrollment.year_id,
    type: enrollment.type,
    isCurrent: enrollment.is_current,
    date: enrollment.date,
    note: enrollment.note ?? undefined,
    className: enrollment.class_full_name ?? enrollment.class_name ?? '',
    studentName: enrollment.student_name,
  }
}

export interface ClassRow extends ClassRoom {
  sectionLabel: string
  studentCount: number
  titularName?: string
  capacityExceeded?: boolean
}

interface ApiClassroom {
  id: string
  establishment_id: string
  school_year_id: string
  academic_structure_node_id: string
  structure_label: string
  full_name?: string
  group_label?: string | null
  division?: string | null
  class_teacher_id?: string | null
  class_teacher_name?: string | null
  name: string
  capacity: number
  student_count: number
  capacity_exceeded?: boolean
}

interface ApiClassroomCollection {
  data: ApiClassroom[]
}

interface ApiClassroomResponse {
  data: ApiClassroom
}

function mapApiClassroom(classroom: ApiClassroom): ClassRow {
  return {
    id: classroom.id,
    schoolId: classroom.establishment_id,
    schoolYearId: classroom.school_year_id,
    academicStructureNodeId: classroom.academic_structure_node_id,
    structureLabel: classroom.structure_label,
    fullName: classroom.full_name ?? classroom.name,
    groupLabel: classroom.group_label ?? undefined,
    division: classroom.division ?? null,
    titularId: classroom.class_teacher_id ?? undefined,
    sectionId: classroom.academic_structure_node_id,
    sectionLabel: classroom.structure_label,
    name: classroom.name,
    level: classroom.structure_label,
    capacity: classroom.capacity,
    studentCount: classroom.student_count,
    titularName: classroom.class_teacher_name ?? undefined,
    capacityExceeded: classroom.capacity_exceeded ?? classroom.student_count > classroom.capacity,
  }
}

export function getClassFullName(classroom: Pick<ClassRow, 'fullName' | 'name'>): string {
  return classroom.fullName?.trim() || classroom.name.trim()
}

export interface CreateClassInput {
  schoolYearId: string
  academicStructureNodeId: string
  division?: string | null
  name?: string
  capacity?: number
}

export interface GuardianRow extends Guardian {
  accountStatus: 'inactive' | 'pending' | 'active' | 'disabled'
  children: { id: string; name: string; className: string }[]
}

export interface StudentInput {
  matricule?: string
  officialStateId?: string
  lastName: string
  postName: string
  firstName: string
  gender: 'M' | 'F'
  birthDate: string
  birthPlace: string
  address: string
  classId: string
  guardian: { existingId?: string; existingParentId?: string; fullName: string; phone: string; email?: string; relation: GuardianLink['relation'] }
}

export type StudentUpdateInput = Pick<Student, 'lastName' | 'postName' | 'firstName' | 'gender' | 'birthDate' | 'birthPlace' | 'address' | 'officialStateId'>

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
 * The student, guardian, enrollment, and class requests below use the versioned Laravel API.
 * Demo data remains available when the API is not configured.
 */
export const studentsService = {
  searchParentCandidates: (schoolId: string, query: string) =>
    run(
      async () => {
        const response = await apiClient.get<ApiParentCandidateCollection>(`/v1/establishments/${schoolId}/parents/search`, { query: { q: query } })
        return response.data.map((candidate): ParentCandidate => ({
          id: candidate.id,
          fullName: candidate.nom_complet,
          phone: candidate.telephone_masque_ou_complet,
          email: candidate.email,
          isCurrentSchoolStaff: candidate.est_personnel_ecole_courante,
          hasBotangiAccount: candidate.compte_botangi_existant,
        }))
      },
      (): ParentCandidate[] => {
        const db = demoDb()
        const normalizedQuery = query.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr')
        const digitsQuery = query.replace(/\D/g, '')
        return db.guardians
          .filter((guardian) => {
            const textMatch = [guardian.fullName, guardian.email ?? ''].some((value) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr').includes(normalizedQuery))
            const digitsMatch = digitsQuery.length >= 2 && guardian.phone.replace(/\D/g, '').includes(digitsQuery)
            return textMatch || digitsMatch
          })
          .slice(0, 20)
          .map((guardian) => ({
            id: guardian.userId ? `user:${guardian.userId}` : `guardian:${guardian.id}`,
            fullName: guardian.fullName,
            phone: guardian.phone,
            email: guardian.email ?? null,
            isCurrentSchoolStaff: false,
            hasBotangiAccount: Boolean(guardian.userId),
          }))
      },
    ),

  list: (schoolId: string) =>
    run(
      async () => {
        const response = await apiClient.get<ApiStudentCollection>(`/v1/establishments/${schoolId}/students`)
        return response.data.map((student) => ({
          ...mapApiStudent(student),
          className: student.class_full_name ?? student.class_name ?? '',
          primaryGuardian: student.primary_guardian ?? undefined,
          balance: student.balance,
        }))
      },
      (): StudentRow[] => {
        const db = demoDb()
        return db.students
          .filter((s) => s.schoolId === schoolId)
          .map((s) => {
            const link = db.guardianLinks.find((l) => l.studentId === s.id && l.isPrimary) ?? db.guardianLinks.find((l) => l.studentId === s.id)
            return {
              ...s,
              className: (() => { const classroom = db.classes.find((c) => c.id === s.classId); return classroom ? getClassFullName(classroom) : '' })(),
              primaryGuardian: db.guardians.find((g) => g.id === link?.guardianId)?.fullName,
              balance: studentBalance(s.id),
            }
          })
      },
    ),

  get: (schoolId: string, studentId: string) =>
    run(
      async () => {
        const response = await apiClient.get<ApiStudentDetailResponse>(`/v1/establishments/${schoolId}/students/${studentId}`)
        return {
          student: mapApiStudent(response.data.student),
          className: response.data.class_full_name ?? response.data.class_name,
          guardians: response.data.guardians.map((guardian) => ({
            ...mapApiGuardian(guardian),
            relation: guardian.relation ?? 'autre',
            isPrimary: guardian.is_primary ?? false,
          })),
          enrollments: response.data.enrollments.map(mapApiEnrollment),
          attendance: response.data.attendance.map(mapApiStudentAttendance),
          charges: response.data.charges,
          payments: response.data.payments,
          balance: response.data.balance,
        }
      },
      (): StudentDetail => {
        const db = demoDb()
        const student = db.students.find((s) => s.id === studentId && s.schoolId === schoolId)
        if (!student) throw new Error('Élève introuvable dans cet établissement.')
        const links = db.guardianLinks.filter((l) => l.studentId === studentId)
        return {
          student,
          className: (() => { const classroom = db.classes.find((c) => c.id === student.classId); return classroom ? getClassFullName(classroom) : '' })(),
          guardians: links.map((l) => ({ ...db.guardians.find((g) => g.id === l.guardianId)!, relation: l.relation, isPrimary: l.isPrimary })),
          enrollments: db.enrollments
            .filter((e) => e.studentId === studentId)
            .map((e) => { const classroom = db.classes.find((c) => c.id === e.classId); return { ...e, className: classroom ? getClassFullName(classroom) : '' } })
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

  update: (schoolId: string, studentId: string, input: StudentUpdateInput) =>
    run(
      async () => {
        const response = await apiClient.patch<ApiStudentResponse>(`/v1/establishments/${schoolId}/students/${studentId}`, {
          numero_officiel_etat: input.officialStateId?.trim() || null,
          last_name: input.lastName.trim(),
          post_name: input.postName.trim() || null,
          first_name: input.firstName.trim(),
          gender: input.gender,
          birth_date: input.birthDate,
          birth_place: input.birthPlace.trim() || null,
          address: input.address.trim() || null,
        })
        return mapApiStudent(response.data)
      },
      () => {
        const student = demoDb().students.find((item) => item.id === studentId && item.schoolId === schoolId)
        if (!student) throw new Error('Élève introuvable dans cet établissement.')
        student.lastName = input.lastName.trim().toUpperCase()
        student.postName = input.postName.trim().toUpperCase()
        student.firstName = input.firstName.trim()
        student.gender = input.gender
        student.birthDate = input.birthDate
        student.birthPlace = input.birthPlace.trim()
        student.address = input.address.trim()
        student.officialStateId = input.officialStateId?.trim() || null
        audit('Dossier élève modifié', `${student.lastName} ${student.postName} ${student.firstName}`, schoolId)
        return student
      },
    ),

  create: (schoolId: string, input: StudentInput, idempotencyKey: string) =>
    run(
      async () => {
        const response = await apiClient.post<ApiStudentResponse>(`/v1/establishments/${schoolId}/students`, {
          matricule: input.matricule?.trim() || null,
          numero_officiel_etat: input.officialStateId?.trim() || null,
          last_name: input.lastName,
          post_name: input.postName,
          first_name: input.firstName,
          gender: input.gender,
          birth_date: input.birthDate,
          birth_place: input.birthPlace,
          address: input.address,
          class_id: input.classId,
          guardian: {
            existing_parent_id: input.guardian.existingParentId ?? null,
            existing_id: input.guardian.existingId ?? null,
            full_name: input.guardian.fullName,
            phone: input.guardian.phone,
            email: input.guardian.email,
            relation: input.guardian.relation,
          },
        }, { headers: { 'Idempotency-Key': idempotencyKey } })
        return mapApiStudent(response.data)
      },
      () => {
        const db = demoDb()
        const school = db.schools.find((s) => s.id === schoolId)!
        const klass = db.classes.find((c) => c.id === input.classId && c.schoolId === schoolId)
        if (!klass) throw new Error('Classe invalide pour cet établissement.')
        const count = db.students.filter((s) => s.schoolId === schoolId && s.classId === klass.id && s.status === 'actif').length
        if (count >= klass.capacity) throw new Error(`La classe ${klass.name} a atteint sa capacité (${klass.capacity}).`)
        const year = db.years.find((y) => y.schoolId === schoolId && y.status === 'en_cours')!
        const seq = db.enrollments.filter((enrollment) => enrollment.schoolId === schoolId && enrollment.yearId === year.id).length + 1
        const manualMatricule = input.matricule?.trim()
        if (manualMatricule && db.students.some((student) => student.schoolId === schoolId && student.matricule === manualMatricule)) {
          throw new Error('Ce matricule existe déjà dans cet établissement.')
        }
        const student: Student = {
          id: demoId('st'),
          schoolId,
          matricule: input.matricule?.trim() || `${school.code}-${year.label.slice(2, 4)}-${String(seq).padStart(4, '0')}`,
          officialStateId: input.officialStateId?.trim() || null,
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
        const parentReference = input.guardian.existingParentId
        const parentUserId = parentReference?.startsWith('user:') ? parentReference.slice(5) : null
        const parentGuardianId = parentReference?.startsWith('guardian:') ? parentReference.slice(9) : null
        let guardianId = input.guardian.existingId
          ?? (parentUserId ? db.guardians.find((guardian) => guardian.userId === parentUserId)?.id : undefined)
          ?? parentGuardianId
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
      async () => {
        const response = await apiClient.post<ApiStudentResponse>(`/v1/establishments/${schoolId}/students/${studentId}/class-change`, { class_id: classId, note })
        return mapApiStudent(response.data)
      },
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
      async () => {
        const response = await apiClient.post<ApiStudentResponse>(`/v1/establishments/${schoolId}/students/${studentId}/status`, { status, reason })
        return mapApiStudent(response.data)
      },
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

  classes: (schoolId: string, schoolYearId?: string) =>
    run(
      async () => {
        const response = await apiClient.get<ApiClassroomCollection>(`/v1/establishments/${schoolId}/classes`, {
          query: { school_year_id: schoolYearId },
        })
        return response.data.map(mapApiClassroom)
      },
      (): ClassRow[] => {
        const db = demoDb()
        return db.classes
          .filter((c) => c.schoolId === schoolId && (!schoolYearId || !c.schoolYearId || c.schoolYearId === schoolYearId))
          .map((c) => {
            const t = db.staff.find((s) => s.id === c.titularId)
            const sectionLabel = db.sections.find((s) => s.id === c.sectionId)?.label ?? ''
            return {
              ...c,
              sectionLabel,
              structureLabel: c.structureLabel ?? [sectionLabel, c.level].filter(Boolean).join(' · '),
              studentCount: db.students.filter((s) => s.classId === c.id && s.status === 'actif').length,
              titularName: t ? `${t.firstName} ${t.lastName}` : undefined,
            }
          })
      },
    ),

  generateClasses: (schoolId: string, schoolYearId: string) =>
    run(
      async () => {
        const response = await apiClient.post<{ data: { created_count: number } }>(`/v1/establishments/${schoolId}/classes/generate`, {
          school_year_id: schoolYearId,
        })
        return response.data.created_count
      },
      () => {
        const db = demoDb()
        const nodes = db.academicStructureNodes.filter((node) => node.schoolYearId === schoolYearId && node.isActive)
        const leafLevels = nodes.filter((node) => node.kind === 'niveau' && !nodes.some((candidate) => candidate.parentId === node.id))
        let createdCount = 0

        for (const node of leafLevels) {
          if (db.classes.some((classroom) => classroom.schoolYearId === schoolYearId && classroom.academicStructureNodeId === node.id && !classroom.division)) continue
          const path = [node]
          let parentId = node.parentId
          while (parentId && path.length <= nodes.length) {
            const parent = nodes.find((candidate) => candidate.id === parentId)
            if (!parent) break
            path.unshift(parent)
            parentId = parent.parentId
          }
          const groupLabel = [...path].reverse().find((item) => item.kind === 'option' || item.kind === 'filiere')?.label
            ?? path.find((item) => item.kind === 'cycle')?.label
            ?? path[0]?.label
            ?? 'Classes'
          const className = path.map((item) => item.label).join(' › ')
          const classroom: ClassRoom = {
            id: demoId('class'),
            schoolId,
            schoolYearId,
            academicStructureNodeId: node.id,
            sectionId: node.id,
            structureLabel: node.label,
            groupLabel,
            name: node.label,
            fullName: className,
            level: node.label,
            division: null,
            capacity: 45,
          }
          db.classes.push(classroom)
          createdCount += 1
        }

        audit('Classes générées', `${createdCount} classe(s) — ${schoolYearId}`, schoolId)
        return createdCount
      },
    ),

  createClass: (schoolId: string, input: CreateClassInput) =>
    run(
      async () => {
        const response = await apiClient.post<ApiClassroomResponse>(`/v1/establishments/${schoolId}/classes`, {
          school_year_id: input.schoolYearId,
          academic_structure_node_id: input.academicStructureNodeId,
          division: input.division?.trim().toUpperCase() || null,
          ...(input.name?.trim() ? { name: input.name.trim() } : {}),
          capacity: input.capacity,
        })
        return mapApiClassroom(response.data)
      },
      (): ClassRow => {
        const db = demoDb()
        const schoolYear = db.schoolYearConfigurations.find((year) => year.id === input.schoolYearId && year.establishmentId === schoolId)
        const node = db.academicStructureNodes.find((item) => item.id === input.academicStructureNodeId && item.schoolYearId === input.schoolYearId && item.isActive)
        if (!schoolYear) throw new Error('Choisissez une année scolaire de cet établissement.')
        if (!node) throw new Error('Choisissez un élément pédagogique actif de cette année.')
        if (node.kind !== 'niveau' || db.academicStructureNodes.some((item) => item.parentId === node.id && item.schoolYearId === input.schoolYearId && item.isActive)) {
          throw new Error('Choisissez un niveau de classe actif sans sous-élément.')
        }
        const capacity = input.capacity ?? 45
        if (!Number.isInteger(capacity) || capacity < 1) throw new Error('La capacité doit être un nombre entier supérieur à zéro.')
        const division = input.division?.trim().toUpperCase() || null
        const duplicate = db.classes.some((item) => item.schoolYearId === input.schoolYearId && item.academicStructureNodeId === input.academicStructureNodeId && (item.division?.trim().toUpperCase() || null) === division)
        if (duplicate) throw new Error('Une classe avec cette division existe déjà pour ce niveau pédagogique.')

        const classroom: ClassRoom = {
          id: demoId('class'),
          schoolId,
          schoolYearId: input.schoolYearId,
          academicStructureNodeId: node.id,
          structureLabel: node.label,
          sectionId: node.id,
          division,
          name: input.name?.trim() || division || node.label,
          fullName: [node.label, division].filter(Boolean).join(' '),
          level: node.label,
          capacity,
        }
        db.classes.push(classroom)
        audit('Classe créée', getClassFullName(classroom), schoolId)
        return { ...classroom, sectionLabel: node.label, studentCount: 0 }
      },
    ),

  updateClass: (schoolId: string, classId: string, input: { capacity: number; division: string | null; academicStructureNodeId: string; titularId: string | null }) =>
    run(
      async () => {
        const response = await apiClient.patch<ApiClassroomResponse>(`/v1/establishments/${schoolId}/classes/${classId}`, {
          capacity: input.capacity,
          division: input.division?.trim().toUpperCase() || null,
          academic_structure_node_id: input.academicStructureNodeId,
          class_teacher_id: input.titularId,
        })
        return mapApiClassroom(response.data)
      },
      () => {
        const db = demoDb()
        const classroom = db.classes.find((item) => item.id === classId && item.schoolId === schoolId)
        if (!classroom) throw new Error('Classe introuvable dans cet établissement.')
        if (!Number.isInteger(input.capacity) || input.capacity < 1) throw new Error('La capacité doit être un nombre entier supérieur à zéro.')
        const division = input.division?.trim().toUpperCase() || null
        const duplicate = db.classes.some((item) => item.id !== classId && item.schoolYearId === classroom.schoolYearId && item.academicStructureNodeId === input.academicStructureNodeId && (item.division?.trim().toUpperCase() || null) === division)
        if (duplicate) throw new Error('Une classe avec cette division existe déjà pour ce niveau pédagogique.')
        const node = db.academicStructureNodes.find((item) => item.id === input.academicStructureNodeId && item.schoolYearId === classroom.schoolYearId && item.isActive)
        if (!node) throw new Error('Choisissez un niveau de classe actif de cette année.')
        classroom.academicStructureNodeId = node.id
        classroom.structureLabel = node.label
        classroom.level = node.label
        classroom.sectionId = node.id
        classroom.division = division
        classroom.name = division || node.label
        classroom.fullName = [node.label, division].filter(Boolean).join(' ')
        classroom.capacity = input.capacity
        classroom.titularId = input.titularId ?? undefined
        const titular = db.staff.find((member) => member.id === input.titularId)
        audit('Classe modifiée', getClassFullName(classroom), schoolId)
        return { ...classroom, sectionLabel: node.label, studentCount: db.students.filter((student) => student.classId === classId && student.status === 'actif').length, titularName: titular ? `${titular.firstName} ${titular.lastName}` : undefined }
      },
    ),

  sections: (schoolId: string) => run(() => apiClient.get<Section[]>(`/schools/${schoolId}/sections`), () => demoDb().sections.filter((s) => s.schoolId === schoolId)),

  enrollments: (schoolId: string) =>
    run(
      async () => {
        const response = await apiClient.get<ApiEnrollmentCollection>(`/v1/establishments/${schoolId}/enrollments`)
        return response.data.map(mapApiEnrollment)
      },
      () => {
        const db = demoDb()
        return db.enrollments
          .filter((e) => e.schoolId === schoolId)
          .map((e) => {
            const st = db.students.find((s) => s.id === e.studentId)
            const classroom = db.classes.find((c) => c.id === e.classId)
            return { ...e, studentName: st ? `${st.lastName} ${st.postName} ${st.firstName}` : '', className: classroom ? getClassFullName(classroom) : '' }
          })
          .sort((a, b) => b.date.localeCompare(a.date))
      },
    ),

  guardians: (schoolId: string) =>
    run(
      async () => {
        const response = await apiClient.get<ApiGuardianCollection>(`/v1/establishments/${schoolId}/guardians`)
        return response.data.map((guardian) => ({
          ...mapApiGuardian(guardian),
          accountStatus: guardian.account_status ?? (guardian.user_id ? 'active' : 'inactive'),
          children: (guardian.children ?? []).map((child) => ({ id: child.id, name: child.name, className: child.class_name })),
        }))
      },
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
            const row = map.get(g.id) ?? { ...g, accountStatus: g.userId ? 'active' : 'inactive', children: [] }
            const classroom = db.classes.find((c) => c.id === st.classId)
            row.children.push({ id: st.id, name: `${st.lastName} ${st.firstName}`, className: classroom ? getClassFullName(classroom) : '' })
            map.set(g.id, row)
          })
        return [...map.values()]
      },
    ),

  activateGuardian: (schoolId: string, guardianId: string) =>
    run(
      async () => {
        const response = await apiClient.post<{
          data: { account_status: 'inactive' | 'pending' | 'active' | 'disabled'; invitation_pending: boolean }
          invitation_sent: boolean
          invitation_logged: boolean
          invitation_channel: string
          manual_code: string | null
          message: string
        }>(`/v1/establishments/${schoolId}/guardians/${guardianId}/activate`)

        return {
          accountStatus: response.data.account_status,
          invitationPending: response.data.invitation_pending,
          invitationSent: response.invitation_sent,
          invitationLogged: response.invitation_logged,
          invitationChannel: response.invitation_channel,
          manualCode: response.manual_code,
          message: response.message,
        }
      },
      () => {
        throw new Error('L’activation des comptes parents nécessite une connexion à l’API Laravel.')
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
  balance: number | null
}
