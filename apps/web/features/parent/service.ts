import { apiClient } from '@/lib/api/client'
import { getPublicAppOrigin } from '@/lib/config/env'
import { run } from '@/lib/api/run'
import { demoDb } from '@/lib/demo/db'
import { computeReportCards } from '@/features/pedagogy/service'
import type { Announcement, Currency, PaymentAllocation, StudentAttendance, StudentPayment } from '@/types/domain'

export interface ChildMoney {
  due: number
  paid: number
  balance: number
}

export type ChildAmounts = Record<Currency, ChildMoney>

export interface ChildSummary {
  studentId: string
  name: string
  matricule: string
  className: string
  schoolId: string
  schoolName: string
  schoolLogoUrl?: string | null
  organizationName: string
  attendanceRate: number | null
  absences: number
  lates: number
  amounts: ChildAmounts
  latestAverage: number | null
  todayExchangeRate: number | null
}

export interface ChildCharge {
  id: string
  label: string
  installmentLabel?: string
  currency: Currency
  amount: number
  discount: number
  due: number
  paid: number
  balance: number
}

export interface ChildEvaluationEntry {
  courseName: string
  evaluationLabel: string
  typeLabel: string
  assessmentDate: string
  score: number
  maxScore: number
}

export interface ParentAnnouncement extends Announcement {
  isRead: boolean
}

export interface ParentAnnouncementFeed {
  items: ParentAnnouncement[]
  unreadCount: number
}

export interface ChildDetail extends ChildSummary {
  attendance: StudentAttendance[]
  payments: (StudentPayment & { feeLabel: string })[]
  charges: ChildCharge[]
  evaluations: { periodLabel: string; entries: ChildEvaluationEntry[] }[]
  announcements: Announcement[]
  activeDerogations: { id: string; subject: string; approvedExpiryDate?: string }[]
}

export interface ParentDerogation {
  id: string
  studentId: string
  studentName: string
  schoolId: string
  schoolName: string
  schoolLogoUrl?: string | null
  schoolMotto?: string | null
  schoolEducationAuthority?: string | null
  schoolManagementNetwork?: string | null
  schoolAddress?: string | null
  schoolApprovalNumber?: string | null
  schoolSecopeNumber?: string | null
  schoolDirectorName?: string | null
  schoolPhone?: string | null
  schoolEmail?: string | null
  schoolEducationDivision?: string | null
  schoolStatutoryTutelle?: string | null
  schoolHealthZone?: string | null
  schoolSealUrl?: string | null
  schoolYearLabel: string
  requestChannel: string
  subject: string
  reason: string
  promisedPaymentDate?: string
  approvedExpiryDate?: string
  status: 'EN_ATTENTE' | 'APPROUVEE' | 'REFUSEE' | 'EXPIREE' | 'HONOREE'
  reviewer?: string
  reviewedAt?: string
  decisionComment?: string
  hasAttachment: boolean
  createdAt: string
}

export interface MobilePaymentTransaction {
  id: string
  reference: string
  studentId: string
  studentName: string
  schoolId: string
  schoolName: string
  schoolLogoUrl?: string | null
  operator: 'MPESA' | 'ORANGE_MONEY' | 'AIRTEL_MONEY'
  payerPhone: string
  amount: number
  currency: Currency
  settlementMode: 'COLLECTE_BOTANGI' | 'MARCHAND_ETABLISSEMENT'
  status: 'INITIEE' | 'EN_ATTENTE_CONFIRMATION' | 'CONFIRMEE' | 'ECHOUEE'
  gatewayDriver: string
  gatewayTransactionId?: string
  receiptId?: string
  receiptNo?: string
  exchangeRate?: number
  exchangeRateDate?: string
  failureReason?: string
  confirmedAt?: string
  allocations: { charge_id: number; amount_applied: string; currency_applied: Currency }[]
  canSimulate: boolean
}

interface ApiAnnouncement {
  id: string
  school_id: string
  school_name?: string
  school_logo_url?: string | null
  title: string
  body: string
  audience: Announcement['audience']
  channels: Announcement['channels']
  published_at: string
  author: string
  is_read?: boolean
}

interface ApiChildSummary {
  student_id: string
  name: string
  matricule: string
  class_name: string
  school_id: string
  school_name: string
  school_logo_url?: string | null
  organization_name: string
  attendance_rate: number | null
  absences: number
  lates: number
  amounts: Record<Currency, { due: string; paid: string; balance: string }>
  latest_average: number | null
  today_exchange_rate?: number | null
}

interface ApiAttendance {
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

interface ApiCharge {
  id: string
  label: string
  installment_label: string | null
  currency: Currency
  amount: number
  discount: number
  due: number
  paid: number
  balance: number
}

interface ApiPayment {
  id: string
  school_id: string
  student_id: string
  charge_id: string
  amount: number
  currency: Currency
  amount_applied: number
  currency_applied: Currency
  allocations: { charge_id: string; fee_label: string; amount_applied: number; currency_applied: Currency }[]
  exchange_rate: number | null
  exchange_rate_date: string | null
  exchange_rate_scope: string | null
  channel: StudentPayment['channel']
  cashbox_id: string | null
  reference: string | null
  receipt_no: string
  date: string
  recorded_by: string
  status: StudentPayment['status']
  fee_label: string
}

interface ApiEvaluationGroup {
  period_label: string
  entries: {
    course_name: string
    evaluation_label: string
    type_label: string
    assessment_date: string
    score: number
    max_score: number
  }[]
}

interface ApiChildDetail extends ApiChildSummary {
  attendance: ApiAttendance[]
  charges: ApiCharge[]
  payments: ApiPayment[]
  evaluations: ApiEvaluationGroup[]
  announcements: ApiAnnouncement[]
  active_derogations?: { id: string; subject: string; approved_expiry_date: string | null }[]
}

interface ApiDerogation extends Omit<ParentDerogation, 'studentId' | 'studentName' | 'schoolId' | 'schoolName' | 'schoolLogoUrl' | 'schoolMotto' | 'schoolEducationAuthority' | 'schoolManagementNetwork' | 'schoolAddress' | 'schoolApprovalNumber' | 'schoolSecopeNumber' | 'schoolDirectorName' | 'schoolPhone' | 'schoolEmail' | 'schoolEducationDivision' | 'schoolStatutoryTutelle' | 'schoolHealthZone' | 'schoolSealUrl' | 'schoolYearLabel' | 'requestChannel' | 'promisedPaymentDate' | 'approvedExpiryDate' | 'reviewedAt' | 'decisionComment' | 'hasAttachment' | 'createdAt'> {
  student_id: string
  student_name: string
  school_id: string
  school_name: string
  school_logo_url?: string | null
  school_motto?: string | null
  school_education_authority?: string | null
  school_management_network?: string | null
  school_address?: string | null
  school_approval_number?: string | null
  school_secope_number?: string | null
  school_director_name?: string | null
  school_phone?: string | null
  school_email?: string | null
  school_proved_sous_division?: string | null
  school_statut_tutelle?: string | null
  school_zone_sante?: string | null
  school_cachet_signature_url?: string | null
  school_year_label: string
  request_channel: string
  promised_payment_date: string | null
  approved_expiry_date: string | null
  reviewed_at: string | null
  decision_comment: string | null
  has_attachment: boolean
  created_at: string
  verification_url?: string
  verification_path?: string
  verification_token?: string
}

interface ApiMobilePayment extends Omit<MobilePaymentTransaction, 'studentId' | 'studentName' | 'schoolId' | 'schoolName' | 'schoolLogoUrl' | 'payerPhone' | 'settlementMode' | 'gatewayDriver' | 'gatewayTransactionId' | 'receiptId' | 'receiptNo' | 'exchangeRate' | 'exchangeRateDate' | 'failureReason' | 'confirmedAt' | 'canSimulate'> {
  student_id: string
  student_name: string
  school_id: string
  school_name: string
  school_logo_url?: string | null
  payer_phone: string
  settlement_mode: MobilePaymentTransaction['settlementMode']
  gateway_driver: string
  gateway_transaction_id: string | null
  receipt_id: string | null
  receipt_no: string | null
  exchange_rate: number | null
  exchange_rate_date: string | null
  failure_reason: string | null
  confirmed_at: string | null
  can_simulate: boolean
}

const mapAnnouncement = (announcement: ApiAnnouncement): Announcement => ({
  id: announcement.id,
  schoolId: announcement.school_id,
  schoolName: announcement.school_name,
  schoolLogoUrl: announcement.school_logo_url ?? null,
  title: announcement.title,
  body: announcement.body,
  audience: announcement.audience,
  channels: announcement.channels,
  publishedAt: announcement.published_at,
  author: announcement.author,
})

const mapParentAnnouncement = (announcement: ApiAnnouncement): ParentAnnouncement => ({
  ...mapAnnouncement(announcement),
  isRead: announcement.is_read ?? false,
})

const mapAmounts = (amounts: ApiChildSummary['amounts']): ChildAmounts => ({
  USD: { due: Number(amounts.USD?.due ?? 0), paid: Number(amounts.USD?.paid ?? 0), balance: Number(amounts.USD?.balance ?? 0) },
  CDF: { due: Number(amounts.CDF?.due ?? 0), paid: Number(amounts.CDF?.paid ?? 0), balance: Number(amounts.CDF?.balance ?? 0) },
})

const mapSummary = (child: ApiChildSummary): ChildSummary => ({
  studentId: child.student_id,
  name: child.name,
  matricule: child.matricule,
  className: child.class_name,
  schoolId: child.school_id,
  schoolName: child.school_name,
  schoolLogoUrl: child.school_logo_url ?? null,
  organizationName: child.organization_name,
  attendanceRate: child.attendance_rate,
  absences: child.absences,
  lates: child.lates,
  amounts: mapAmounts(child.amounts),
  latestAverage: child.latest_average,
  todayExchangeRate: child.today_exchange_rate === null || child.today_exchange_rate === undefined ? null : Number(child.today_exchange_rate),
})

const mapDerogation = (item: ApiDerogation): ParentDerogation => ({
  id: item.id,
  studentId: item.student_id,
  studentName: item.student_name,
  schoolId: item.school_id,
  schoolName: item.school_name,
  schoolLogoUrl: item.school_logo_url ?? null,
  schoolMotto: item.school_motto ?? null,
  schoolEducationAuthority: item.school_education_authority ?? null,
  schoolManagementNetwork: item.school_management_network ?? null,
  schoolAddress: item.school_address ?? null,
  schoolApprovalNumber: item.school_approval_number ?? null,
  schoolSecopeNumber: item.school_secope_number ?? null,
  schoolDirectorName: item.school_director_name ?? null,
  schoolPhone: item.school_phone ?? null,
  schoolEmail: item.school_email ?? null,
  schoolEducationDivision: item.school_proved_sous_division ?? null,
  schoolStatutoryTutelle: item.school_statut_tutelle ?? null,
  schoolHealthZone: item.school_zone_sante ?? null,
  schoolSealUrl: item.school_cachet_signature_url ?? null,
  schoolYearLabel: item.school_year_label,
  requestChannel: item.request_channel,
  subject: item.subject,
  reason: item.reason,
  promisedPaymentDate: item.promised_payment_date ?? undefined,
  approvedExpiryDate: item.approved_expiry_date ?? undefined,
  status: item.status,
  reviewer: item.reviewer,
  reviewedAt: item.reviewed_at ?? undefined,
  decisionComment: item.decision_comment ?? undefined,
  hasAttachment: item.has_attachment,
  createdAt: item.created_at,
})

const mapMobilePayment = (item: ApiMobilePayment): MobilePaymentTransaction => ({
  id: item.id,
  reference: item.reference,
  studentId: item.student_id,
  studentName: item.student_name,
  schoolId: item.school_id,
  schoolName: item.school_name,
  schoolLogoUrl: item.school_logo_url ?? null,
  operator: item.operator,
  payerPhone: item.payer_phone,
  amount: Number(item.amount),
  currency: item.currency,
  settlementMode: item.settlement_mode,
  status: item.status,
  gatewayDriver: item.gateway_driver,
  gatewayTransactionId: item.gateway_transaction_id ?? undefined,
  receiptId: item.receipt_id ?? undefined,
  receiptNo: item.receipt_no ?? undefined,
  exchangeRate: item.exchange_rate === null ? undefined : Number(item.exchange_rate),
  exchangeRateDate: item.exchange_rate_date ?? undefined,
  failureReason: item.failure_reason ?? undefined,
  confirmedAt: item.confirmed_at ?? undefined,
  allocations: item.allocations,
  canSimulate: item.can_simulate,
})

const mapAttendance = (record: ApiAttendance): StudentAttendance => ({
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
})

const mapPayment = (payment: ApiPayment): StudentPayment & { feeLabel: string } => ({
  id: payment.id,
  schoolId: payment.school_id,
  studentId: payment.student_id,
  chargeId: payment.charge_id,
  amount: payment.amount,
  currency: payment.currency,
  amountApplied: payment.amount_applied,
  currencyApplied: payment.currency_applied,
  allocations: payment.allocations.map((allocation): PaymentAllocation => ({
    chargeId: allocation.charge_id,
    feeLabel: allocation.fee_label,
    amountApplied: allocation.amount_applied,
    currencyApplied: allocation.currency_applied,
  })),
  exchangeRate: payment.exchange_rate,
  exchangeRateDate: payment.exchange_rate_date ?? undefined,
  exchangeRateScope: payment.exchange_rate_scope ?? undefined,
  channel: payment.channel,
  cashboxId: payment.cashbox_id,
  reference: payment.reference ?? undefined,
  receiptNo: payment.receipt_no,
  date: payment.date,
  recordedBy: payment.recorded_by,
  status: payment.status,
  feeLabel: payment.fee_label,
})

/** Only children explicitly linked to this guardian are ever returned (server-enforced in API mode). */
function linkedStudentIds(guardianId: string) {
  return demoDb().guardianLinks.filter((link) => link.guardianId === guardianId).map((link) => link.studentId)
}

function emptyAmounts(): ChildAmounts {
  return { USD: { due: 0, paid: 0, balance: 0 }, CDF: { due: 0, paid: 0, balance: 0 } }
}

function summary(studentId: string): ChildSummary {
  const db = demoDb()
  const student = db.students.find((item) => item.id === studentId)!
  const school = db.schools.find((item) => item.id === student.schoolId)!
  const attendance = db.studentAttendance.filter((record) => record.studentId === student.id && record.sessionId === 'journee')
  const presentCount = attendance.filter((record) => record.status === 'present' || record.status === 'retard').length
  const studentCharges = db.charges.filter((charge) => charge.studentId === student.id)
  const payments = db.payments.filter((payment) => payment.studentId === student.id && payment.status === 'valide')
  const amounts = emptyAmounts()

  for (const charge of studentCharges) {
    amounts[charge.currency].due += Math.max(0, charge.amount - charge.discount)
  }
  for (const payment of payments) {
    if (payment.allocations?.length) {
      for (const allocation of payment.allocations) amounts[allocation.currencyApplied].paid += allocation.amountApplied
    } else {
      amounts[payment.currencyApplied ?? payment.currency].paid += payment.amountApplied ?? payment.amount
    }
  }
  for (const currency of ['USD', 'CDF'] as const) {
    amounts[currency].due = Math.round(amounts[currency].due * 100) / 100
    amounts[currency].paid = Math.round(amounts[currency].paid * 100) / 100
    amounts[currency].balance = Math.max(0, Math.round((amounts[currency].due - amounts[currency].paid) * 100) / 100)
  }

  const periods = db.periods.filter((period) => period.schoolId === student.schoolId).sort((left, right) => right.order - left.order)
  let latestAverage: number | null = null
  for (const period of periods) {
    const card = computeReportCards(student.schoolId, student.classId, period.id).find((item) => item.studentId === student.id)
    if (card?.overall != null) {
      latestAverage = card.overall
      break
    }
  }

  return {
    studentId: student.id,
    name: `${student.lastName} ${student.postName} ${student.firstName}`,
    matricule: student.matricule,
    className: db.classes.find((item) => item.id === student.classId)?.fullName ?? db.classes.find((item) => item.id === student.classId)?.name ?? '',
    schoolId: school.id,
    schoolName: school.name,
    organizationName: db.organizations.find((organization) => organization.id === school.organizationId)?.name ?? '',
    attendanceRate: attendance.length ? (presentCount / attendance.length) * 100 : null,
    absences: attendance.filter((record) => record.status === 'absent').length,
    lates: attendance.filter((record) => record.status === 'retard').length,
    amounts,
    latestAverage,
    todayExchangeRate: null,
  }
}

function demoChild(studentId: string): ChildDetail {
  const db = demoDb()
  const student = db.students.find((item) => item.id === studentId)!
  const base = summary(studentId)
  const evaluations = db.evaluations
    .filter((evaluation) => evaluation.schoolId === student.schoolId && evaluation.classId === student.classId && evaluation.status === 'validee')
    .flatMap((evaluation) => {
      const grade = db.grades.find((item) => item.evaluationId === evaluation.id && item.studentId === studentId)
      const period = db.periods.find((item) => item.id === evaluation.periodId)
      const course = db.subjects.find((item) => item.id === evaluation.subjectId)
      return grade?.score === null || grade === undefined ? [] : [{
        periodLabel: period?.label ?? 'Période scolaire',
        entry: { courseName: course?.name ?? '', evaluationLabel: evaluation.label, typeLabel: evaluation.typeLabel, assessmentDate: evaluation.date, score: grade.score, maxScore: evaluation.maxScore },
      }]
    })
    .reduce<{ periodLabel: string; entries: ChildEvaluationEntry[] }[]>((groups, item) => {
      let group = groups.find((current) => current.periodLabel === item.periodLabel)
      if (!group) {
        group = { periodLabel: item.periodLabel, entries: [] }
        groups.push(group)
      }
      group.entries.push(item.entry)
      return groups
    }, [])

  return {
    ...base,
    attendance: db.studentAttendance.filter((record) => record.studentId === studentId && record.sessionId === 'journee').sort((left, right) => right.date.localeCompare(left.date)),
    payments: db.payments
      .filter((payment) => payment.studentId === studentId)
      .map((payment) => ({ ...payment, feeLabel: db.fees.find((fee) => fee.id === db.charges.find((charge) => charge.id === payment.chargeId)?.feeId)?.label ?? '' }))
      .sort((left, right) => right.date.localeCompare(left.date)),
    charges: db.charges
      .filter((charge) => charge.studentId === studentId)
      .map((charge) => {
        const paid = db.payments.filter((payment) => payment.chargeId === charge.id && payment.status === 'valide').reduce((sum, payment) => sum + (payment.amountApplied ?? payment.amount), 0)
        const due = Math.max(0, charge.amount - charge.discount)
        return { id: charge.id, label: db.fees.find((fee) => fee.id === charge.feeId)?.label ?? '', currency: charge.currency, amount: charge.amount, discount: charge.discount, due, paid, balance: Math.max(0, due - paid) }
      }),
    evaluations,
    announcements: db.announcements.filter((announcement) => announcement.schoolId === student.schoolId && (announcement.audience === 'tous' || announcement.audience === 'parents')).sort((left, right) => right.publishedAt.localeCompare(left.publishedAt)),
    activeDerogations: [],
  }
}

function mapChildDetail(child: ApiChildDetail): ChildDetail {
  return {
    ...mapSummary(child),
    attendance: child.attendance.map(mapAttendance),
    payments: child.payments.map(mapPayment),
    charges: child.charges.map((charge) => ({ ...charge, installmentLabel: charge.installment_label ?? undefined })),
    evaluations: child.evaluations.map((group) => ({
      periodLabel: group.period_label,
      entries: group.entries.map((entry) => ({
        courseName: entry.course_name,
        evaluationLabel: entry.evaluation_label,
        typeLabel: entry.type_label,
        assessmentDate: entry.assessment_date,
        score: entry.score,
        maxScore: entry.max_score,
      })),
    })),
    announcements: child.announcements.map(mapAnnouncement),
    activeDerogations: (child.active_derogations ?? []).map((item) => ({ id: item.id, subject: item.subject, approvedExpiryDate: item.approved_expiry_date ?? undefined })),
  }
}

export const parentService = {
  announcements: (guardianId: string) =>
    run(
      async () => {
        const response = await apiClient.get<{ data: ApiAnnouncement[]; unread_count: number }>('/v1/guardian/announcements')
        return { items: response.data.map(mapParentAnnouncement), unreadCount: response.unread_count }
      },
      () => {
        const schoolIds = new Set(linkedStudentIds(guardianId).map((studentId) => summary(studentId).schoolId))
        const items = demoDb().announcements
          .filter((announcement) => schoolIds.has(announcement.schoolId) && (announcement.audience === 'tous' || announcement.audience === 'parents'))
          .sort((left, right) => right.publishedAt.localeCompare(left.publishedAt))
          .map((announcement) => ({ ...announcement, isRead: false }))
        return { items, unreadCount: items.length }
      },
    ),

  markAnnouncementRead: (announcementId: string) =>
    run(
      () => apiClient.post<void>(`/v1/guardian/announcements/${encodeURIComponent(announcementId)}/read`),
      () => undefined,
    ),

  children: (guardianId: string) =>
    run(
      async () => {
        const response = await apiClient.get<{ data: ApiChildSummary[] }>('/v1/guardian/children')
        return response.data.map(mapSummary)
      },
      () => linkedStudentIds(guardianId).map(summary),
    ),

  child: (guardianId: string, studentId: string) =>
    run(
      async () => {
        const response = await apiClient.get<{ data: ApiChildDetail }>(`/v1/guardian/children/${encodeURIComponent(studentId)}`)
        return mapChildDetail(response.data)
      },
      () => {
        if (!linkedStudentIds(guardianId).includes(studentId)) throw new Error("Cet élève n'est pas associé à votre compte.")
        return demoChild(studentId)
      },
    ),

  derogations: () =>
    run(
      async () => {
        const response = await apiClient.get<{ data: ApiDerogation[] }>('/v1/guardian/derogations')
        return response.data.map(mapDerogation)
      },
      () => [],
    ),

  requestDerogation: (studentId: string, input: { subject: string; reason: string; promisedPaymentDate?: string; attachment?: File }) => {
    const form = new FormData()
    form.set('subject', input.subject)
    form.set('reason', input.reason)
    if (input.promisedPaymentDate) form.set('promised_payment_date', input.promisedPaymentDate)
    if (input.attachment) form.set('attachment', input.attachment)
    return run(
      async () => {
        const response = await apiClient.post<{ data: ApiDerogation }>(`/v1/guardian/children/${encodeURIComponent(studentId)}/derogations`, form)
        return mapDerogation(response.data)
      },
      () => { throw new Error('Les demandes de dérogation nécessitent une connexion à Botangi.') },
    )
  },

  derogationTicket: async (derogationId: string) => {
    const response = await apiClient.get<{ data: ApiDerogation & { verification_url?: string; verification_path?: string; verification_token?: string } }>(`/v1/guardian/derogations/${encodeURIComponent(derogationId)}/ticket`)
    const path = response.data.verification_path ?? response.data.verification_url ?? ''
    const appOrigin = getPublicAppOrigin() || window.location.origin
    const verificationUrl = response.data.verification_token
      ? new URL(`/verify?token=${encodeURIComponent(response.data.verification_token)}`, appOrigin).toString()
      : path.startsWith('http') ? path : new URL(`/verify?path=${encodeURIComponent(path)}`, appOrigin).toString()
    return { derogation: mapDerogation(response.data), verificationUrl }
  },

  initiateMobilePayment: async (studentId: string, input: { operator: string; payer_phone: string; currency: Currency; idempotency_key: string; allocations: { charge_id: number; amount_applied: string }[] }) => {
    const response = await apiClient.post<{ data: ApiMobilePayment }>(`/v1/guardian/children/${encodeURIComponent(studentId)}/mobile-payments`, input)
    return mapMobilePayment(response.data)
  },

  mobilePayment: async (transactionId: string) => {
    const response = await apiClient.get<{ data: ApiMobilePayment }>(`/v1/guardian/mobile-payments/${encodeURIComponent(transactionId)}`)
    return mapMobilePayment(response.data)
  },

  simulateMobilePayment: async (transactionId: string, outcome: 'success' | 'failure') => {
    const response = await apiClient.post<{ data: ApiMobilePayment }>(`/v1/guardian/mobile-payments/${encodeURIComponent(transactionId)}/simulate`, { outcome })
    return mapMobilePayment(response.data)
  },

  downloadMobileReceipt: (transactionId: string, format: 'thermal' | 'a4' | 'a5' = 'thermal') => apiClient.download(`/v1/guardian/mobile-payments/${encodeURIComponent(transactionId)}/receipt?format=${format}`),
}
