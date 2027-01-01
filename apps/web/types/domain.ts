export type ID = string
export type Currency = 'USD' | 'CDF'
export type PaymentChannel = 'especes' | 'banque' | 'mobile_money'

/* ---------- Tenancy ---------- */
export interface Organization {
  id: ID
  name: string
  kind: 'groupe' | 'independant' | 'autre'
  ownerName: string
  city: string
  phone: string
  email: string
  status: 'active' | 'suspendue'
  createdAt: string
}

export type EstablishmentProfileOptionField = 'school_type' | 'administrative_status'

export const ESTABLISHMENT_PUBLIC_CONVENTIONNE_STATUS = 'Public - Conventionné'

export const ESTABLISHMENT_MANAGEMENT_NETWORKS = [
  { code: 'ENC', label: 'Écoles Non Conventionnées / Officielles' },
  { code: 'ECC', label: 'Écoles Conventionnées Catholiques' },
  { code: 'ECP', label: 'Écoles Conventionnées Protestantes' },
  { code: 'ECK', label: 'Écoles Conventionnées Kimbanguistes' },
  { code: 'ECI', label: 'Écoles Conventionnées Islamiques' },
  { code: 'ECS', label: 'Écoles Conventionnées Salutistes — Armée du Salut' },
  { code: 'ECF', label: 'Écoles Conventionnées de la Fraternité' },
  { code: 'EPA', label: 'Écoles Privées Agréées' },
] as const

export type EstablishmentManagementNetwork = typeof ESTABLISHMENT_MANAGEMENT_NETWORKS[number]['code']

export interface EstablishmentProfileOption {
  id: ID
  organizationId: ID | null
  organizationName: string | null
  field: EstablishmentProfileOptionField
  label: string
  isActive: boolean
}

export type SchoolKind = 'maternelle' | 'primaire' | 'secondaire' | 'complexe' | 'itm' | 'autre'

export interface School {
  id: ID
  organizationId: ID
  name: string
  shortName: string
  code: string
  kind: SchoolKind
  city: string
  province?: string
  provinceId?: string
  cityId?: string
  commune: string
  communeId?: string
  quartier?: string
  quartierId?: string
  locality?: string
  communeName?: string
  quartierName?: string
  address: string
  logoUrl?: string | null
  motto?: string | null
  educationAuthority?: string | null
  approvalNumber?: string | null
  secopeNumber?: string | null
  directorUserId?: string | null
  phoneSecondary?: string | null
  email?: string | null
  statutoryTutelle?: string | null
  network?: EstablishmentManagementNetwork | null
  educationDivision?: string | null
  healthZone?: string | null
  sealUrl?: string | null
  phone: string
  directorName: string
  status: 'active' | 'suspendue'
  profile?: {
    schoolType: string
    administrativeStatus: string | null
    managementNetwork: EstablishmentManagementNetwork | null
    academicModules?: string[]
    academicOptions?: Record<string, string[]>
    customAcademicOptions?: Record<string, string[]>
  }
  createdAt: string
}

/* ---------- Users, roles, permissions ---------- */
export type Scope = 'platform' | 'organization' | 'school' | 'guardian'

export interface Role {
  id: ID
  code?: string
  label: string
  scope: Scope
  description: string
  permissions: string[]
  permissionDetails?: { code: string; label: string; description: string | null }[]
}

export interface Membership {
  scope: Scope
  scopeId: ID | null
  roleId: ID
  staffMemberId?: ID | null
}

export interface User {
  id: ID
  name: string
  email: string | null
  phone?: string
  memberships: Membership[]
  invitationPending?: boolean
  lastLoginAt?: string
  status: 'actif' | 'desactive'
}

/* ---------- Academic structure ---------- */
export interface SchoolYear {
  id: ID
  schoolId: ID
  label: string
  startDate: string
  endDate: string
  status: 'en_cours' | 'cloturee' | 'planifiee'
}

export interface SchoolYearConfiguration {
  id: ID
  establishmentId: ID
  label: string
  startDate: string | null
  endDate: string | null
  isCurrent: boolean
  academicRegime?: AcademicRegime
}

export type AcademicRegime = 'semestriel' | 'trimestriel'
export type AcademicPeriodType = 'SEMESTRE' | 'PERIODE' | 'EXAMEN' | 'TRIMESTRE'

export interface AcademicGradingScheme {
  id: ID
  schoolId: ID
  schoolYearId: ID
  version: number
  scaleMaximum: number
  passMark: number | null
  sourceReference: string
  isActive: boolean
  createdAt: string | null
  periodCoefficients: { academicPeriodId: ID; periodLabel: string; periodType: AcademicPeriodType; coefficient: number }[]
}

export type AcademicStructureKind = 'cycle' | 'niveau' | 'section' | 'option' | 'filiere'

export interface AcademicStructureNode {
  id: ID
  schoolYearId: ID
  parentId: ID | null
  kind: AcademicStructureKind
  label: string
  position: number
  isActive: boolean
}

export interface Period {
  id: ID
  schoolId: ID
  yearId: ID
  label: string
  order: number
  parentId?: ID | null
  type?: AcademicPeriodType
  isActive?: boolean
  startDate?: string | null
  endDate?: string | null
  status: 'ouverte' | 'cloturee'
  closedAt?: string | null
  closureType?: string | null
}

export interface Section {
  id: ID
  schoolId: ID
  label: string
}

export interface ClassRoom {
  id: ID
  schoolId: ID
  sectionId: ID
  name: string
  level: string
  option?: string
  capacity: number
  titularId?: ID
  schoolYearId?: ID
  academicStructureNodeId?: ID
  structureLabel?: string
  fullName?: string
  groupLabel?: string
  division?: string | null
}

export interface Subject {
  id: ID
  schoolId: ID
  name: string
  code: string
  schoolYearId?: ID
  academicStructureNodeId?: ID
  structureLabel?: string
  activityType?: string | null
  isActive?: boolean
}

/* ---------- People ---------- */
export type StudentStatus = 'actif' | 'transfere' | 'radie' | 'suspendu'

export interface Student {
  id: ID
  schoolId: ID
  matricule: string
  officialStateId?: string | null
  lastName: string
  postName: string
  firstName: string
  gender: 'M' | 'F'
  birthDate: string
  birthPlace: string
  address: string
  classId: ID
  status: StudentStatus
  guardianIds: ID[]
  /** True when a parent on the active enrollment is a member of this school’s staff. */
  parentIsStaff?: boolean
  enrolledAt: string
}

export interface Guardian {
  id: ID
  /** Global BOTANGI account: one guardian, potentially many schools/organizations */
  userId?: ID
  fullName: string
  phone: string
  email?: string
  profession?: string
  address: string
}

export interface GuardianLink {
  guardianId: ID
  studentId: ID
  relation: 'pere' | 'mere' | 'tuteur' | 'autre'
  isPrimary: boolean
}

export interface Enrollment {
  id: ID
  studentId: ID
  schoolId: ID
  classId: ID
  yearId: ID
  type: 'inscription' | 'reinscription' | 'transfert_entrant' | 'changement_classe'
  date: string
  isCurrent?: boolean
  note?: string
}

export type StaffCategory = 'enseignant' | 'autorite' | 'administratif' | 'appui'

export interface StaffFunction {
  id: ID
  schoolId: ID
  label: string
  category: StaffCategory
  isActive?: boolean
}

export interface StaffMember {
  id: ID
  schoolId: ID
  matricule: string
  firstName: string
  lastName: string
  gender: 'M' | 'F'
  functionId: ID
  phone: string
  email?: string
  status: 'actif' | 'suspendu' | 'conge' | 'parti'
  scheduledStart: string
  scheduledEnd: string
  hiredAt: string
}

export interface TeacherAssignment {
  id: ID
  staffId: ID
  classId: ID
  subjectId: ID
  dayOfWeek?: number
  start?: string
  end?: string
  isActive?: boolean
}

/* ---------- Attendance ---------- */
export type StudentAttendanceStatus = 'present' | 'absent' | 'retard' | 'depart_anticipe'
export type JustificationStatus = 'aucune' | 'en_attente' | 'acceptee' | 'rejetee'

export interface StudentAttendance {
  id: ID
  schoolId: ID
  studentId: ID
  classId: ID
  date: string
  /** 'journee' = physical presence in the school; otherwise a course session id */
  sessionId: 'journee' | ID
  status: StudentAttendanceStatus
  justification: JustificationStatus
  reason?: string
  attachmentName?: string
  recordedBy: string
  recordedAt: string
}

export type StaffPresenceStatus = 'present' | 'retard' | 'absent' | 'permission' | 'conge' | 'non_renseignee'
export type CheckInMethod = 'manuel' | 'pointage' | 'qr' | 'nfc'

/** Physical presence of a staff member (teacher or not) in the school */
export interface StaffPresence {
  id: ID
  schoolId: ID
  staffId: ID
  date: string
  arrival?: string
  departure?: string
  status: StaffPresenceStatus
  justification: JustificationStatus
  reason?: string
  method: CheckInMethod
  recordedBy: string
}

/** A scheduled course: teacher presence AT THE COURSE, distinct from presence in school */
export interface CourseSession {
  id: ID
  schoolId: ID
  staffId: ID
  classId: ID
  subjectId: ID
  date: string
  start: string
  end: string
  teacherStatus: 'tenue' | 'retard' | 'absent' | 'non_renseignee'
}

export interface AttendanceAuditEntry {
  id: ID
  at: string
  actor: string
  action: string
  target: string
}

/* ---------- Pedagogy ---------- */
export interface Evaluation {
  id: ID
  schoolId: ID
  classId: ID
  subjectId: ID
  periodId: ID
  typeLabel: string
  label: string
  maxScore: number
  date: string
  status: 'brouillon' | 'validee'
}

export interface Grade {
  evaluationId: ID
  studentId: ID
  score: number | null
}

/* ---------- School finance (school revenue) ---------- */
export interface EstablishmentExchangeRate {
  id: ID
  schoolId: ID
  effectiveDate: string
  cdfPerUsd: number
  recordedBy: string
}

export interface FeeCategory {
  id: ID
  schoolId: ID
  label: string
  code?: string
  referenceCurrency?: Currency
  isRequired?: boolean
  displayOrder?: number
  isActive?: boolean
}

export interface Fee {
  id: ID
  schoolId: ID
  categoryId?: ID
  categoryLabel?: string
  label: string
  amount: number
  currency: Currency
  classIds: ID[] | 'all'
  periodLabel: string
  yearId: ID
}

export interface StudentCharge {
  id: ID
  schoolId: ID
  studentId: ID
  feeId: ID
  amount: number
  discount: number
  currency: Currency
  discounts?: StudentFeeDiscount[]
}

export interface StudentFeeDiscount {
  id: ID
  chargeId: ID
  kind: 'remise' | 'annulation' | 'exoneration'
  amount: number
  reason: string
  recordedAt: string
  recordedBy: string
  reversalOfId: ID | null
  isReversed?: boolean
  reversalId?: ID | null
}

export interface StudentPayment {
  id: ID
  schoolId: ID
  studentId: ID
  chargeId: ID
  amount: number
  currency: Currency
  amountApplied?: number
  currencyApplied?: Currency
  allocations?: PaymentAllocation[]
  exchangeRate?: number | null
  exchangeRateDate?: string | null
  exchangeRateScope?: string | null
  channel: PaymentChannel
  cashboxId?: ID | null
  reference?: string
  receiptNo: string
  date: string
  recordedBy: string
  status: 'valide' | 'annule'
  cancelReason?: string
}

export interface PaymentAllocation {
  chargeId: ID
  feeLabel: string
  amountApplied: number
  currencyApplied: Currency
}

/* ---------- School expenses ---------- */
export type ExpenseStatus =
  | 'brouillon'
  | 'en_attente'
  | 'approuvee'
  | 'rejetee'
  | 'partiellement_payee'
  | 'payee'
  | 'annulee'

export interface ExpenseCategory {
  id: ID
  schoolId: ID
  label: string
  monthlyBudgetUsd: number
  monthlyBudgetCdf: number
  isActive?: boolean
}

export interface ExpenseEvent {
  at: string
  actor: string
  action: string
  note?: string
}

export interface ExpensePaymentRecord {
  id: ID
  amountReceived: number
  currencyReceived: Currency
  amountApplied: number
  currencyApplied: Currency
  cashboxName: string
  paidAt: string
}

export interface Expense {
  id: ID
  schoolId: ID
  reference: string
  categoryId: ID
  description: string
  beneficiary: string
  amount: number
  currency: Currency
  date: string
  status: ExpenseStatus
  paidAmount: number
  attachmentName?: string
  attachmentUrl?: string | null
  history: ExpenseEvent[]
  payments?: ExpensePaymentRecord[]
}

/* ---------- Cash ---------- */
export interface Cashbox {
  id: ID
  schoolId: ID
  name: string
  channel: PaymentChannel
  currency: Currency
  status: 'ouverte' | 'fermee'
  openingBalance: number
  openedAt?: string
  closedAt?: string
  lastCountedBalance?: number
}

export interface CashMovement {
  id: ID
  schoolId: ID
  cashboxId: ID
  direction: 'entree' | 'sortie'
  amount: number
  currency?: Currency
  label: string
  source: 'paiement_eleve' | 'depense' | 'ajustement' | 'ouverture' | 'cloture'
  sourceRef?: string
  date: string
  actor: string
  status: 'valide' | 'annule'
}

export interface CashClosure {
  id: ID
  schoolId: ID
  cashboxId: ID
  cashboxName: string
  currency: Currency
  closureDate: string
  openingBalance: number
  totalIn: number
  totalOut: number
  theoreticalBalance: number
  countedBalance: number
  difference: number
  note?: string
  closedBy: string
  closedAt: string
}

/* ---------- BOTANGI subscriptions (platform revenue) ---------- */
export interface Plan {
  id: ID
  name: string
  monthlyPrice: number
  currency: Currency
  studentLimit: number | null
  features: string[]
}

export interface Subscription {
  id: ID
  schoolId: ID
  planId: ID
  status: 'actif' | 'essai' | 'expire' | 'suspendu'
  startDate: string
  endDate: string
}

export interface PlatformInvoice {
  id: ID
  number: string
  organizationId: ID
  schoolId: ID
  periodLabel: string
  amount: number
  paidAmount: number
  currency: Currency
  issuedAt: string
  dueDate: string
  status: 'emise' | 'partiellement_payee' | 'payee' | 'en_retard' | 'annulee'
}

export interface PlatformPayment {
  id: ID
  organizationId: ID
  amount: number
  currency: Currency
  method: 'virement' | 'mobile_money' | 'especes'
  reference: string
  date: string
  allocations: { invoiceId: ID; amount: number }[]
}

/* ---------- Communication ---------- */
export interface Announcement {
  id: ID
  schoolId: ID
  schoolName?: string
  schoolLogoUrl?: string | null
  title: string
  body: string
  audience: 'tous' | 'parents' | 'enseignants' | 'personnel'
  targetType?: 'school' | 'cycle' | 'option' | 'classroom'
  targetIds?: string[]
  channels: ('in_app' | 'sms' | 'email' | 'whatsapp')[]
  publishedAt: string
  author: string
}

export interface AppNotification {
  id: ID
  title: string
  body: string
  kind: 'absence' | 'retard' | 'finance' | 'resultat' | 'systeme' | 'annonce'
  createdAt: string
  read: boolean
  href?: string
}

export interface AuditLog {
  id: ID
  at: string
  actor: string
  action: string
  target: string
  context: string
}
