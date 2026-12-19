import { apiClient } from '@/lib/api/client'
import { run } from '@/lib/api/run'
import { demoDb, demoId, nowIso } from '@/lib/demo/db'
import type { StaffCategory, StaffFunction, StaffMember } from '@/types/domain'

export interface StaffRow extends StaffMember {
  functionLabel: string
  category: StaffCategory
}

export interface StaffInput {
  matricule?: string
  functionId: string
  lastName: string
  firstName: string
  gender: 'M' | 'F'
  phone: string
  email: string
  status: StaffMember['status']
  scheduledStart: string
  scheduledEnd: string
  hiredAt: string
}

interface ApiStaffFunction {
  id: string
  establishment_id: string
  label: string
  category: StaffCategory
  is_active: boolean
}

interface ApiStaffMember {
  id: string
  establishment_id: string
  staff_function_id: string
  function_label: string
  category: StaffCategory
  matricule: string
  last_name: string
  first_name: string
  gender: 'M' | 'F'
  phone: string
  email: string | null
  status: StaffMember['status']
  scheduled_start: string
  scheduled_end: string
  hired_at: string
}

interface ApiCollection<T> {
  data: T[]
}

interface ApiResponse<T> {
  data: T
}

function mapFunction(item: ApiStaffFunction): StaffFunction {
  return {
    id: item.id,
    schoolId: item.establishment_id,
    label: item.label,
    category: item.category,
    isActive: item.is_active,
  }
}

function mapStaff(item: ApiStaffMember): StaffRow {
  return {
    id: item.id,
    schoolId: item.establishment_id,
    functionId: item.staff_function_id,
    functionLabel: item.function_label,
    category: item.category,
    matricule: item.matricule,
    lastName: item.last_name,
    firstName: item.first_name,
    gender: item.gender,
    phone: item.phone,
    email: item.email ?? '',
    status: item.status,
    scheduledStart: item.scheduled_start,
    scheduledEnd: item.scheduled_end,
    hiredAt: item.hired_at,
  }
}

function toApi(input: StaffInput) {
  return {
    ...(input.matricule?.trim() ? { matricule: input.matricule.trim() } : {}),
    staff_function_id: input.functionId,
    last_name: input.lastName.trim(),
    first_name: input.firstName.trim(),
    gender: input.gender,
    phone: input.phone.trim(),
    email: input.email.trim() || null,
    status: input.status,
    scheduled_start: input.scheduledStart,
    scheduled_end: input.scheduledEnd,
    hired_at: input.hiredAt,
  }
}

function audit(action: string, target: string, schoolId: string) {
  const db = demoDb()
  db.auditLogs.unshift({ id: demoId('audit'), at: nowIso(), actor: 'Direction', action, target, context: db.schools.find((school) => school.id === schoolId)?.shortName ?? '' })
}

export const staffService = {
  list: (schoolId: string) => run(
    async () => {
      const response = await apiClient.get<ApiCollection<ApiStaffMember>>(`/v1/establishments/${schoolId}/staff`)
      return response.data.map(mapStaff)
    },
    (): StaffRow[] => {
      const db = demoDb()
      return db.staff
        .filter((member) => member.schoolId === schoolId)
        .map((member) => {
          const fn = db.staffFunctions.find((item) => item.id === member.functionId)
          return { ...member, functionLabel: fn?.label ?? '', category: fn?.category ?? 'appui' }
        })
    },
  ),

  functions: (schoolId: string) => run(
    async () => {
      const response = await apiClient.get<ApiCollection<ApiStaffFunction>>(`/v1/establishments/${schoolId}/staff-functions`)
      return response.data.map(mapFunction)
    },
    () => demoDb().staffFunctions.filter((item) => item.schoolId === schoolId).map((item) => ({ isActive: true, ...item })),
  ),

  create: (schoolId: string, input: StaffInput, idempotencyKey: string) => run(
    async () => {
      const response = await apiClient.post<ApiResponse<ApiStaffMember>>(
        `/v1/establishments/${schoolId}/staff`,
        toApi(input),
        { headers: { 'Idempotency-Key': idempotencyKey } },
      )
      return mapStaff(response.data)
    },
    () => {
      const db = demoDb()
      const school = db.schools.find((item) => item.id === schoolId)
      const fn = db.staffFunctions.find((item) => item.id === input.functionId && item.schoolId === schoolId)
      if (!school || !fn) throw new Error('Choisissez une fonction de cet établissement.')
      const nextNumber = db.staff.filter((member) => member.schoolId === schoolId).length + 1
      const prefix = (school.code || 'ETB').replace(/[^A-Z]/gi, '').slice(0, 4).toUpperCase() || 'ETB'
      const member: StaffMember = {
        id: demoId('staff'),
        schoolId,
        matricule: input.matricule?.trim() || `${prefix}-P-${String(nextNumber).padStart(6, '0')}`,
        functionId: input.functionId,
        firstName: input.firstName.trim(),
        lastName: input.lastName.trim().toUpperCase(),
        gender: input.gender,
        phone: input.phone.trim(),
        email: input.email.trim() || undefined,
        status: input.status,
        scheduledStart: input.scheduledStart,
        scheduledEnd: input.scheduledEnd,
        hiredAt: input.hiredAt,
      }
      db.staff.push(member)
      audit('Membre du personnel créé', `${member.lastName} ${member.firstName}`, schoolId)
      return { ...member, functionLabel: fn.label, category: fn.category }
    },
  ),

  update: (schoolId: string, staffId: string, input: StaffInput) => run(
    async () => {
      const response = await apiClient.patch<ApiResponse<ApiStaffMember>>(
        `/v1/establishments/${schoolId}/staff/${staffId}`,
        toApi(input),
      )
      return mapStaff(response.data)
    },
    () => {
      const db = demoDb()
      const member = db.staff.find((item) => item.id === staffId && item.schoolId === schoolId)
      const fn = db.staffFunctions.find((item) => item.id === input.functionId && item.schoolId === schoolId)
      if (!member || !fn) throw new Error('Membre du personnel ou fonction introuvable.')
      Object.assign(member, {
        functionId: input.functionId,
        firstName: input.firstName.trim(),
        lastName: input.lastName.trim().toUpperCase(),
        gender: input.gender,
        phone: input.phone.trim(),
        email: input.email.trim() || undefined,
        status: input.status,
        scheduledStart: input.scheduledStart,
        scheduledEnd: input.scheduledEnd,
        hiredAt: input.hiredAt,
      })
      audit('Dossier du personnel modifié', `${member.lastName} ${member.firstName}`, schoolId)
      return { ...member, functionLabel: fn.label, category: fn.category }
    },
  ),

  createFunction: (schoolId: string, label: string, category: StaffCategory) => run(
    async () => {
      const response = await apiClient.post<ApiResponse<ApiStaffFunction>>(`/v1/establishments/${schoolId}/staff-functions`, { label: label.trim(), category })
      return mapFunction(response.data)
    },
    () => {
      const db = demoDb()
      if (db.staffFunctions.some((item) => item.schoolId === schoolId && item.label.toLowerCase() === label.trim().toLowerCase())) {
        throw new Error('Cette fonction existe déjà dans l’établissement.')
      }
      const fn: StaffFunction = { id: demoId('function'), schoolId, label: label.trim(), category, isActive: true }
      db.staffFunctions.push(fn)
      audit('Fonction du personnel ajoutée', fn.label, schoolId)
      return fn
    },
  ),

  setFunctionActive: (schoolId: string, functionId: string, isActive: boolean) => run(
    async () => {
      const response = await apiClient.patch<ApiResponse<ApiStaffFunction>>(`/v1/establishments/${schoolId}/staff-functions/${functionId}`, { is_active: isActive })
      return mapFunction(response.data)
    },
    () => {
      const fn = demoDb().staffFunctions.find((item) => item.id === functionId && item.schoolId === schoolId)
      if (!fn) throw new Error('Fonction introuvable.')
      const updated = { ...fn, isActive }
      Object.assign(fn, updated)
      audit(isActive ? 'Fonction réactivée' : 'Fonction désactivée', fn.label, schoolId)
      return updated
    },
  ),
}
