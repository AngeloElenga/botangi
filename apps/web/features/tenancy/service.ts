import { apiClient } from '@/lib/api/client'
import { run } from '@/lib/api/run'
import { demoDb, demoId, nowIso } from '@/lib/demo/db'
import { schoolMetrics, type SchoolMetrics } from '@/lib/demo/metrics'
import { DEMO_ROLES } from '@/lib/demo/roles'
import type { EstablishmentLocationInput } from '@/features/geography/service'
import type { AcademicRegime, AcademicStructureKind, AcademicStructureNode, AuditLog, EstablishmentManagementNetwork, EstablishmentProfileOption, EstablishmentProfileOptionField, Organization, Plan, PlatformInvoice, PlatformPayment, Role, School, SchoolYearConfiguration, Subscription, User } from '@/types/domain'

export interface OrganizationSummary {
  id: string
  name: string
  schoolCount: number
  createdAt: string
  status?: Organization['status']
  outstandingInvoices?: number
}

export interface AcademicModuleOption {
  id: string
  section: string
  label: string
  kind: 'option' | 'filiere'
  levels: string[]
}

export interface AcademicModuleDefinition {
  id: string
  label: string
  profileLabel: string
  cycleLabel: string
  levels?: string[]
  options?: AcademicModuleOption[]
  customKind?: 'option' | 'filiere'
  customSection?: string
}

export interface EstablishmentAcademicProfile {
  schoolType: string
  administrativeStatus: string | null
  managementNetwork: EstablishmentManagementNetwork | null
  academicModules?: string[]
  academicOptions?: Record<string, string[]>
  customAcademicOptions?: Record<string, string[]>
}

interface ApiAcademicModule {
  id: string
  label: string
  profile_label: string
  cycle_label: string
  levels?: string[]
  options?: AcademicModuleOption[]
  custom_kind?: 'option' | 'filiere'
  custom_section?: string
}

function mapApiAcademicModule(module: ApiAcademicModule): AcademicModuleDefinition {
  return {
    id: module.id,
    label: module.label,
    profileLabel: module.profile_label,
    cycleLabel: module.cycle_label,
    levels: module.levels,
    options: module.options,
    customKind: module.custom_kind,
    customSection: module.custom_section,
  }
}

const DEMO_HUMANITIES_LEVELS = ['1re année', '2e année', '3e année', '4e année']
const DEMO_A2_LEVELS = ['1re année', '2e année', '3e année', '4e année']
const DEMO_A3_LEVELS = ['1re année', '2e année', '3e année']
const demoModuleOption = (id: string, section: string, label: string, kind: 'option' | 'filiere' = 'option', levels = DEMO_HUMANITIES_LEVELS): AcademicModuleOption => ({ id, section, label, kind, levels })
const DEMO_ACADEMIC_MODULES: AcademicModuleDefinition[] = [
  { id: 'maternelle', label: 'Maternelle', profileLabel: 'Maternelle', cycleLabel: 'Enseignement maternel', levels: ['1re année', '2e année', '3e année'] },
  { id: 'primaire', label: 'Primaire', profileLabel: 'Primaire', cycleLabel: 'Enseignement primaire', levels: ['1re année', '2e année', '3e année', '4e année', '5e année', '6e année'] },
  { id: 'cteb', label: 'Secondaire CTEB', profileLabel: 'Cycle terminal de l’éducation de base (CTEB)', cycleLabel: 'Cycle terminal de l’éducation de base (CTEB)', levels: ['7e année', '8e année'] },
  { id: 'humanites_generales', label: 'Humanités générales', profileLabel: 'Secondaire général', cycleLabel: 'Humanités générales', customKind: 'option', customSection: 'Options personnalisées', options: [
    demoModuleOption('latin_philo', 'Littéraire', 'Latin-Philo'), demoModuleOption('biologie_chimie', 'Scientifique', 'Biologie-Chimie'), demoModuleOption('math_physique', 'Scientifique', 'Math-Physique'), demoModuleOption('pedagogie_generale', 'Pédagogique', 'Pédagogie Générale'), demoModuleOption('education_physique', 'Pédagogique', 'Éducation Physique'),
  ] },
  { id: 'humanites_techniques', label: 'Humanités techniques et professionnelles', profileLabel: 'Secondaire technique et professionnel', cycleLabel: 'Humanités techniques et professionnelles', customKind: 'option', customSection: 'Options personnalisées', options: [
    demoModuleOption('commerciale_gestion', 'Commerciale & Gestion', 'Commerciale et Gestion'), demoModuleOption('mecanique_generale', 'Technique Industrielle', 'Mécanique Générale'), demoModuleOption('mecanique_automobile', 'Technique Industrielle', 'Mécanique Automobile'), demoModuleOption('electricite', 'Technique Industrielle', 'Électricité'), demoModuleOption('electronique', 'Technique Industrielle', 'Électronique'), demoModuleOption('construction', 'Technique Industrielle', 'Construction'), demoModuleOption('sociale', 'Technique Sociale & Artistique', 'Sociale'), demoModuleOption('coupe_couture', 'Technique Sociale & Artistique', 'Coupe et Couture'), demoModuleOption('hotellerie_restauration', 'Technique Sociale & Artistique', 'Hôtellerie et Restauration'),
  ] },
  { id: 'itm', label: 'ITM / Sciences de Santé (A2)', profileLabel: 'Secondaire technique et professionnel - ITM', cycleLabel: 'Humanités techniques (ITM)', customKind: 'filiere', customSection: 'Filières personnalisées', options: [
    demoModuleOption('sciences_infirmieres', 'Sciences de Santé', 'Sciences Infirmières', 'filiere', DEMO_A2_LEVELS), demoModuleOption('accoucheuse', 'Sciences de Santé', 'Accoucheuse (Sage-femme)', 'filiere', DEMO_A2_LEVELS), demoModuleOption('technique_laboratoire', 'Sciences de Santé', 'Technique de Laboratoire', 'filiere', DEMO_A2_LEVELS), demoModuleOption('assistant_pharmacie', 'Sciences de Santé', 'Assistant en Pharmacie', 'filiere', DEMO_A2_LEVELS), demoModuleOption('assainissement_hygiene', 'Sciences de Santé', 'Assainissement / Hygiène', 'filiere', DEMO_A2_LEVELS),
  ] },
  { id: 'professionnel_a3', label: 'Formation professionnelle / IEM (A3)', profileLabel: 'Centre de formation professionnelle', cycleLabel: 'Centre de formation professionnelle / IEM (A3)', customKind: 'filiere', customSection: 'Filières personnalisées', options: [
    demoModuleOption('aide_soignant_iem', 'Filières professionnelles', 'Aide-soignant (IEM)', 'filiere', DEMO_A3_LEVELS), demoModuleOption('informatique_bureautique', 'Filières professionnelles', 'Informatique & Bureautique', 'filiere', DEMO_A3_LEVELS), demoModuleOption('coupe_couture_a3', 'Filières professionnelles', 'Coupe & Couture', 'filiere', DEMO_A3_LEVELS), demoModuleOption('mecanique_auto_a3', 'Filières professionnelles', 'Mécanique Auto', 'filiere', DEMO_A3_LEVELS), demoModuleOption('menuiserie', 'Filières professionnelles', 'Menuiserie', 'filiere', DEMO_A3_LEVELS),
  ] },
  { id: 'superieur_lmd', label: 'Supérieur / Universitaire (LMD)', profileLabel: 'Établissement d’enseignement supérieur et universitaire', cycleLabel: 'Enseignement supérieur et universitaire (LMD)', customKind: 'option', customSection: 'Mentions personnalisées', options: [
    demoModuleOption('soins_infirmiers_lmd', 'Sciences de la Santé', 'Soins Infirmiers', 'option', ['L1', 'L2', 'L3', 'M1', 'M2']), demoModuleOption('sage_femme_lmd', 'Sciences de la Santé', 'Sage-femme', 'option', ['L1', 'L2', 'L3', 'M1', 'M2']), demoModuleOption('gestion_lmd', 'Sciences Économiques & Gestion', 'Gestion', 'option', ['L1', 'L2', 'L3', 'M1', 'M2']), demoModuleOption('informatique_lmd', 'Sciences & Technologies', 'Informatique', 'option', ['L1', 'L2', 'L3', 'M1', 'M2']),
  ] },
]

function demoProfileLabel(moduleIds: string[]): string {
  const modules = DEMO_ACADEMIC_MODULES.filter((module) => moduleIds.includes(module.id))
  if (modules.length === 1) return modules[0].profileLabel
  if (modules.length > 1) return `Complexe scolaire (${modules.map((module) => module.label).join(', ')})`
  return 'Autre'
}

interface ApiOrganization {
  id: string
  name: string
  establishments_count: number
  created_at: string
}

interface ApiOrganizationCollection {
  data: ApiOrganization[]
}

interface ApiOrganizationResponse {
  data: ApiOrganization
}

function mapApiOrganization(organization: ApiOrganization): OrganizationSummary {
  return {
    id: organization.id,
    name: organization.name,
    schoolCount: organization.establishments_count,
    createdAt: organization.created_at,
  }
}

interface ApiPlatformUser {
  id: string
  name: string
  email: string | null
  phone?: string | null
  status: 'actif' | 'desactive'
  context_label: string
  role_label: string
  memberships: { scope: 'platform' | 'organization' | 'school'; scope_id: string | null; role_id: string; staff_member_id?: string | null }[]
  created?: boolean
  invitation_pending?: boolean
}

interface ApiRole {
  id: string
  code: string
  label: string
  scope: 'platform' | 'organization' | 'school'
  description: string | null
  permissions: string[]
  permission_details?: { code: string; label: string; description: string | null }[]
}

export interface EstablishmentTeacherCandidate {
  id: string
  name: string
  email: string | null
  phone: string | null
  function: string
}

function mapApiRole(role: ApiRole): Role {
  return {
    id: role.id,
    code: role.code,
    label: role.label,
    scope: role.scope,
    description: role.description ?? '',
    permissions: role.permissions,
    permissionDetails: role.permission_details,
  }
}

function mapApiPlatformUser(user: ApiPlatformUser): User & { contextLabel: string; roleLabel: string } {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone ?? undefined,
    status: user.status,
    invitationPending: user.invitation_pending ?? false,
    contextLabel: user.context_label,
    roleLabel: user.role_label,
    memberships: user.memberships.map((membership) => ({
      scope: membership.scope,
      scopeId: membership.scope_id,
      roleId: membership.role_id,
      staffMemberId: membership.staff_member_id ?? null,
    })),
  }
}

export interface EstablishmentSummary {
  id: string
  code: string | null
  organizationId: string
  organizationName: string
  name: string
  timezone: string | null
  matriculePrefix: string | null
  provinceId?: string | null
  cityId?: string | null
  communeId?: string | null
  quartierId?: string | null
  province?: string | null
  city?: string | null
  commune?: string | null
  quartier?: string | null
  locality?: string | null
  communeName?: string | null
  quartierName?: string | null
  address?: string | null
  logoUrl?: string | null
  motto?: string | null
  educationAuthority?: string | null
  approvalNumber?: string | null
  secopeNumber?: string | null
  directorName?: string | null
  directorUserId?: string | null
  phone?: string | null
  phoneSecondary?: string | null
  email?: string | null
  slogan?: string | null
  statutoryTutelle?: string | null
  network?: EstablishmentManagementNetwork | null
  educationDivision?: string | null
  healthZone?: string | null
  sealUrl?: string | null
  profile: EstablishmentAcademicProfile | null
  createdAt: string
}

interface ApiEstablishmentProfile {
  school_type: string
  administrative_status: string | null
  management_network: EstablishmentManagementNetwork | null
  academic_modules?: string[]
  academic_options?: Record<string, string[]>
  custom_academic_options?: Record<string, string[]>
}

interface ApiEstablishment {
  id: string
  code: string | null
  organization_id: string
  organization_name: string
  name: string
  timezone: string | null
  matricule_prefix: string | null
  province_id?: string | null
  province?: string | null
  city_id?: string | null
  city?: string | null
  commune_id?: string | null
  commune?: string | null
  quartier_id?: string | null
  quartier?: string | null
  locality?: string | null
  commune_name?: string | null
  quartier_name?: string | null
  address?: string | null
  logo_path?: string | null
  logo_url?: string | null
  motto?: string | null
  education_authority?: string | null
  approval_number?: string | null
  secope_number?: string | null
  directeur_nom?: string | null
  directeur_user_id?: string | null
  telephone?: string | null
  telephone_secondaire?: string | null
  email?: string | null
  devise_slogan?: string | null
  statut_tutelle?: string | null
  reseau?: EstablishmentManagementNetwork | null
  numero_agrement?: string | null
  code_secope?: string | null
  proved_sous_division?: string | null
  zone_sante?: string | null
  cachet_signature_url?: string | null
  profile: ApiEstablishmentProfile | null
  created_at: string
}

interface ApiEstablishmentProfileResponse {
  data: {
    id: string
    establishment_id: string
    school_type: string
    administrative_status: string | null
    management_network: EstablishmentManagementNetwork | null
    academic_modules?: string[]
    academic_options?: Record<string, string[]>
    custom_academic_options?: Record<string, string[]>
    valid_from: string | null
    valid_until: string | null
  }
}

interface ApiEstablishmentProfileOption {
  id: string
  organization_id: string | null
  organization_name: string | null
  field: EstablishmentProfileOptionField
  label: string
  is_active: boolean
}

interface ApiEstablishmentProfileOptionCollection {
  data: ApiEstablishmentProfileOption[]
}

interface ApiEstablishmentProfileOptionResponse {
  data: ApiEstablishmentProfileOption
}

interface ApiSchoolYear {
  id: string
  establishment_id: string
  label: string
  start_date: string | null
  end_date: string | null
  is_current: boolean
  academic_regime?: AcademicRegime
}

interface ApiSchoolYearCollection {
  data: ApiSchoolYear[]
}

interface ApiSchoolYearResponse {
  data: ApiSchoolYear
}

interface ApiAcademicStructureNode {
  id: string
  school_year_id: string
  parent_id: string | null
  kind: AcademicStructureKind
  label: string
  position: number
  is_active: boolean
}

interface ApiAcademicStructureCollection {
  data: ApiAcademicStructureNode[]
}

interface ApiAcademicStructureResponse {
  data: ApiAcademicStructureNode
}

interface ApiAcademicStructureTemplateCompletionResponse {
  data: {
    created_count: number
    template_available: boolean
  }
}

interface ApiEstablishmentResponse {
  data: ApiEstablishment
}

export interface EstablishmentDirectorCandidate {
  id: string
  name: string
  email: string | null
  phone: string | null
}

function mapApiEstablishment(establishment: ApiEstablishment): EstablishmentSummary {
  return {
    id: establishment.id,
    code: establishment.code,
    organizationId: establishment.organization_id,
    organizationName: establishment.organization_name,
    name: establishment.name,
    timezone: establishment.timezone,
    matriculePrefix: establishment.matricule_prefix,
    provinceId: establishment.province_id ?? null,
    cityId: establishment.city_id ?? null,
    communeId: establishment.commune_id ?? null,
    quartierId: establishment.quartier_id ?? null,
    province: establishment.province,
    city: establishment.city ?? establishment.locality,
    commune: establishment.commune ?? establishment.commune_name,
    quartier: establishment.quartier ?? establishment.quartier_name,
    locality: establishment.locality,
    communeName: establishment.commune_name,
    quartierName: establishment.quartier_name,
    address: establishment.address,
    logoUrl: establishment.logo_url ?? null,
    motto: establishment.devise_slogan ?? establishment.motto ?? null,
    educationAuthority: establishment.education_authority ?? null,
    approvalNumber: establishment.numero_agrement ?? establishment.approval_number ?? null,
    secopeNumber: establishment.code_secope ?? establishment.secope_number ?? null,
    directorName: establishment.directeur_nom ?? null,
    directorUserId: establishment.directeur_user_id ?? null,
    phone: establishment.telephone ?? null,
    phoneSecondary: establishment.telephone_secondaire ?? null,
    email: establishment.email ?? null,
    slogan: establishment.devise_slogan ?? establishment.motto ?? null,
    statutoryTutelle: establishment.statut_tutelle ?? establishment.profile?.administrative_status ?? null,
    network: establishment.reseau ?? establishment.profile?.management_network ?? null,
    educationDivision: establishment.proved_sous_division ?? null,
    healthZone: establishment.zone_sante ?? null,
    sealUrl: establishment.cachet_signature_url ?? null,
    profile: establishment.profile ? {
      schoolType: establishment.profile.school_type,
      administrativeStatus: establishment.profile.administrative_status,
      managementNetwork: establishment.profile.management_network,
      academicModules: establishment.profile.academic_modules ?? [],
      academicOptions: establishment.profile.academic_options ?? {},
      customAcademicOptions: establishment.profile.custom_academic_options ?? {},
    } : null,
    createdAt: establishment.created_at,
  }
}

function mapApiEstablishmentProfileOption(option: ApiEstablishmentProfileOption): EstablishmentProfileOption {
  return {
    id: option.id,
    organizationId: option.organization_id,
    organizationName: option.organization_name,
    field: option.field,
    label: option.label,
    isActive: option.is_active,
  }
}

function mapApiSchoolYear(schoolYear: ApiSchoolYear): SchoolYearConfiguration {
  return {
    id: schoolYear.id,
    establishmentId: schoolYear.establishment_id,
    label: schoolYear.label,
    startDate: schoolYear.start_date,
    endDate: schoolYear.end_date,
    isCurrent: schoolYear.is_current,
    academicRegime: schoolYear.academic_regime ?? 'semestriel',
  }
}

function mapApiAcademicStructureNode(node: ApiAcademicStructureNode): AcademicStructureNode {
  return {
    id: node.id,
    schoolYearId: node.school_year_id,
    parentId: node.parent_id,
    kind: node.kind,
    label: node.label,
    position: node.position,
    isActive: node.is_active,
  }
}

export interface SchoolWithMetrics extends School {
  metrics: SchoolMetrics
  organizationName: string
  metricsAvailable?: boolean
  subscription?: Subscription & { planName: string }
}

export interface PlatformDashboardSummary {
  organizationsCount: number
  establishmentsCount: number
  activeStudentsCount: number
  subscriptions: {
    trialing: number
    active: number
    pendingPayment: number
    pendingVerification: number
    expired: number
  }
}

interface ApiPlatformDashboardSummary {
  data: {
    organizations_count: number
    establishments_count: number
    active_students_count: number
    subscriptions: {
      trialing: number
      active: number
      pending_payment: number
      pending_verification: number
      expired: number
    }
  }
}

function apiCollection<T>(response: unknown, resourceName: string): T[] {
  if (Array.isArray(response)) return response as T[]

  if (response && typeof response === 'object' && 'data' in response) {
    const data = (response as { data?: unknown }).data
    if (Array.isArray(data)) return data as T[]
  }

  throw new Error(`La réponse reçue pour ${resourceName} n’est pas une liste valide.`)
}

const emptySchoolMetrics: SchoolMetrics = {
  students: 0,
  studentsTotal: 0,
  girls: 0,
  staff: 0,
  teachers: 0,
  attendanceRate: 0,
  absentToday: 0,
  lateToday: 0,
  classesTotal: 0,
  classesWithRoll: 0,
  staffPresent: 0,
  staffExpected: 0,
  staffAbsent: 0,
  expected: 0,
  collected: 0,
  collectionRate: 0,
  outstanding: 0,
  expensesPaid: 0,
  expensesPendingCount: 0,
  expensesPendingAmount: 0,
  cashBalance: 0,
  pendingJustifications: 0,
  sessionsToday: 0,
  sessionsMissing: 0,
  sessionsTeacherAbsent: 0,
}

function mapApiEstablishmentToSchool(establishment: ApiEstablishment): SchoolWithMetrics {
  return {
    id: establishment.id,
    organizationId: establishment.organization_id,
    name: establishment.name,
    shortName: establishment.name,
    code: establishment.code ?? establishment.matricule_prefix ?? `ETB${establishment.id}`,
    kind: 'autre',
    province: establishment.province ?? '',
    provinceId: establishment.province_id ?? undefined,
    city: establishment.city ?? establishment.locality ?? '',
    cityId: establishment.city_id ?? undefined,
    commune: establishment.commune ?? establishment.commune_name ?? '',
    communeId: establishment.commune_id ?? undefined,
    quartier: establishment.quartier ?? establishment.quartier_name ?? '',
    quartierId: establishment.quartier_id ?? undefined,
    locality: establishment.locality ?? '',
    communeName: establishment.commune_name ?? '',
    quartierName: establishment.quartier_name ?? '',
    address: establishment.address ?? '',
    logoUrl: establishment.logo_url ?? null,
    motto: establishment.devise_slogan ?? establishment.motto ?? null,
    educationAuthority: establishment.education_authority ?? null,
    approvalNumber: establishment.numero_agrement ?? establishment.approval_number ?? null,
    secopeNumber: establishment.code_secope ?? establishment.secope_number ?? null,
    directorName: establishment.directeur_nom ?? '',
    directorUserId: establishment.directeur_user_id ?? null,
    phone: establishment.telephone ?? '',
    phoneSecondary: establishment.telephone_secondaire ?? null,
    email: establishment.email ?? null,
    statutoryTutelle: establishment.statut_tutelle ?? establishment.profile?.administrative_status ?? null,
    network: establishment.reseau ?? establishment.profile?.management_network ?? null,
    educationDivision: establishment.proved_sous_division ?? null,
    healthZone: establishment.zone_sante ?? null,
    sealUrl: establishment.cachet_signature_url ?? null,
    status: 'active',
    profile: establishment.profile ? {
      schoolType: establishment.profile.school_type,
      administrativeStatus: establishment.profile.administrative_status,
      managementNetwork: establishment.profile.management_network,
      academicModules: establishment.profile.academic_modules ?? [],
      academicOptions: establishment.profile.academic_options ?? {},
      customAcademicOptions: establishment.profile.custom_academic_options ?? {},
    } : undefined,
    createdAt: establishment.created_at,
    metrics: { ...emptySchoolMetrics },
    organizationName: establishment.organization_name,
    metricsAvailable: false,
  }
}

function updateDemoEstablishment(input: {
  establishmentId: string
  name: string
  directorName?: string | null
  directorUserId?: string | null
  phone?: string | null
  phoneSecondary?: string | null
  email?: string | null
  motto?: string | null
  educationAuthority?: string | null
  approvalNumber?: string | null
  secopeNumber?: string | null
  statutoryTutelle?: string | null
  network?: EstablishmentManagementNetwork | null
  educationDivision?: string | null
  healthZone?: string | null
} & EstablishmentLocationInput): School {
  const school = demoDb().schools.find((item) => item.id === input.establishmentId)
  if (!school) throw new Error('Établissement introuvable.')

  school.name = input.name
  school.shortName = input.name
  school.provinceId = input.province_id ?? undefined
  school.cityId = input.city_id ?? undefined
  school.communeId = input.commune_id ?? undefined
  school.quartierId = input.quartier_id ?? undefined
  school.locality = input.locality ?? ''
  school.communeName = input.commune_name ?? ''
  school.quartierName = input.quartier_name ?? ''
  school.address = input.address ?? ''
  school.directorName = input.directorName ?? ''
  school.directorUserId = input.directorUserId ?? null
  school.phone = input.phone ?? ''
  school.phoneSecondary = input.phoneSecondary ?? null
  school.email = input.email ?? null
  school.motto = input.motto ?? null
  school.educationAuthority = input.educationAuthority ?? null
  school.approvalNumber = input.approvalNumber ?? null
  school.secopeNumber = input.secopeNumber ?? null
  school.statutoryTutelle = input.statutoryTutelle ?? null
  school.network = input.network ?? null
  school.educationDivision = input.educationDivision ?? null
  school.healthZone = input.healthZone ?? null
  if (!input.city_id) school.city = input.locality ?? ''
  if (!input.commune_id) school.commune = input.commune_name ?? ''
  if (!input.quartier_id) school.quartier = input.quartier_name ?? ''
  audit('Responsable de l’établissement', 'Informations de l’établissement modifiées', school.name, school.organizationId)
  return school
}

function audit(actor: string, action: string, target: string, context: string) {
  demoDb().auditLogs.unshift({ id: demoId('audit'), at: nowIso(), actor, action, target, context })
}

/**
 * Endpoint hypotheses:
 *  GET  /platform/organizations           POST /platform/organizations
 *  GET  /platform/schools?organization_id POST /organizations/{id}/schools
 *  GET  /organizations/{id}/schools/metrics
 *  GET  /platform/plans  /platform/subscriptions  /platform/invoices  /platform/payments
 *  POST /platform/payments  { organization_id, amount, method, reference, allocations[] }
 *  GET  /platform/audit-logs  /roles  /organizations/{id}/users
 */
export const tenancyService = {
  platformDashboard: () => run(
    async () => {
      const response = await apiClient.get<ApiPlatformDashboardSummary>('/v1/platform/dashboard')
      return {
        organizationsCount: response.data.organizations_count,
        establishmentsCount: response.data.establishments_count,
        activeStudentsCount: response.data.active_students_count,
        subscriptions: {
          trialing: response.data.subscriptions.trialing,
          active: response.data.subscriptions.active,
          pendingPayment: response.data.subscriptions.pending_payment,
          pendingVerification: response.data.subscriptions.pending_verification,
          expired: response.data.subscriptions.expired,
        },
      }
    },
    () => {
      const db = demoDb()
      return {
        organizationsCount: db.organizations.length,
        establishmentsCount: db.schools.length,
        activeStudentsCount: db.students.filter((student) => student.status === 'actif').length,
        subscriptions: {
          trialing: db.subscriptions.filter((subscription) => subscription.status === 'essai').length,
          active: db.subscriptions.filter((subscription) => subscription.status === 'actif').length,
          pendingPayment: 0,
          pendingVerification: 0,
          expired: db.subscriptions.filter((subscription) => subscription.status === 'expire').length,
        },
      }
    },
  ),
  organizations: () =>
    run(
      async () => {
        const response = await apiClient.get<ApiOrganizationCollection>('/v1/platform/organizations')
        return response.data.map(mapApiOrganization)
      },
      (): OrganizationSummary[] => {
        const db = demoDb()
        return db.organizations.map((organization) => ({
          id: organization.id,
          name: organization.name,
          schoolCount: db.schools.filter((school) => school.organizationId === organization.id).length,
          createdAt: organization.createdAt,
        }))
      },
    ),
  establishments: () =>
    run(
      async () => {
        const response = await apiClient.get<unknown>('/v1/platform/establishments')
        return apiCollection<ApiEstablishment>(response, 'établissements').map(mapApiEstablishment)
      },
      (): EstablishmentSummary[] => {
        const db = demoDb()
        return db.schools.map((school) => ({
          id: school.id,
          code: `ETB-${school.id.slice(-6).toUpperCase()}`,
          organizationId: school.organizationId,
          organizationName: db.organizations.find((organization) => organization.id === school.organizationId)?.name ?? '',
          name: school.name,
          timezone: null,
          matriculePrefix: school.code || null,
          profile: school.profile ?? null,
          createdAt: school.createdAt,
        }))
      },
    ),

  establishmentProfileOptions: (establishmentId?: string) =>
    run(
      async () => {
        const url = establishmentId
          ? `/v1/establishments/${establishmentId}/profile-options`
          : '/v1/platform/establishment-profile-options'
        const response = await apiClient.get<ApiEstablishmentProfileOptionCollection>(url)
        return response.data.map(mapApiEstablishmentProfileOption)
      },
      () => demoDb().establishmentProfileOptions,
    ),

  academicModuleCatalog: (establishmentId: string) =>
    run(
      async () => {
        const response = await apiClient.get<{ data: ApiAcademicModule[] }>(`/v1/establishments/${establishmentId}/academic-module-catalog`)
        return response.data.map(mapApiAcademicModule)
      },
      () => DEMO_ACADEMIC_MODULES,
    ),

  createEstablishmentProfileOption: (input: { organizationId: string | null; field: EstablishmentProfileOptionField; label: string }) =>
    run(
      async () => {
        const response = await apiClient.post<ApiEstablishmentProfileOptionResponse>('/v1/platform/establishment-profile-options', {
          organization_id: input.organizationId,
          field: input.field,
          label: input.label,
        })
        return mapApiEstablishmentProfileOption(response.data)
      },
      () => {
        const db = demoDb()
        const scopeMatches = (option: EstablishmentProfileOption) => input.organizationId === null
          || option.organizationId === null
          || option.organizationId === input.organizationId
        if (db.establishmentProfileOptions.some((option) => option.field === input.field && option.label.toLocaleLowerCase() === input.label.toLocaleLowerCase() && scopeMatches(option))) {
          throw new Error('Cette option existe déjà dans le périmètre choisi.')
        }
        const option: EstablishmentProfileOption = {
          id: demoId('profile-option'),
          organizationId: input.organizationId,
          organizationName: input.organizationId ? db.organizations.find((organization) => organization.id === input.organizationId)?.name ?? null : null,
          field: input.field,
          label: input.label,
          isActive: true,
        }
        db.establishmentProfileOptions.push(option)
        audit('Super administrateur', 'Option de profil ajoutée', option.label, option.organizationName ?? 'Tous les établissements')
        return option
      },
    ),

  setEstablishmentProfileOptionActive: (optionId: string, isActive: boolean) =>
    run(
      async () => {
        const response = await apiClient.patch<ApiEstablishmentProfileOptionResponse>(`/v1/platform/establishment-profile-options/${optionId}`, { is_active: isActive })
        return mapApiEstablishmentProfileOption(response.data)
      },
      () => {
        const option = demoDb().establishmentProfileOptions.find((item) => item.id === optionId)
        if (!option) throw new Error('Option introuvable.')
        option.isActive = isActive
        audit('Super administrateur', isActive ? 'Option de profil réactivée' : 'Option de profil désactivée', option.label, option.organizationName ?? 'Tous les établissements')
        return option
      },
    ),

  schoolYears: (establishmentId: string) =>
    run(
      async () => {
        const response = await apiClient.get<ApiSchoolYearCollection>(`/v1/establishments/${establishmentId}/school-years`)
        return response.data.map(mapApiSchoolYear)
      },
      () => demoDb().schoolYearConfigurations.filter((year) => year.establishmentId === establishmentId),
    ),

  createSchoolYear: (input: { establishmentId: string; label: string; startDate: string | null; endDate: string | null; isCurrent: boolean; academicRegime?: AcademicRegime }) =>
    run(
      async () => {
        const response = await apiClient.post<ApiSchoolYearResponse>(`/v1/establishments/${input.establishmentId}/school-years`, {
          label: input.label,
          start_date: input.startDate,
          end_date: input.endDate,
          is_current: input.isCurrent,
          academic_regime: input.academicRegime ?? 'semestriel',
        })
        return mapApiSchoolYear(response.data)
      },
      () => {
        const db = demoDb()
        if (db.schoolYearConfigurations.some((year) => year.establishmentId === input.establishmentId && year.label.toLocaleLowerCase() === input.label.toLocaleLowerCase())) {
          throw new Error('Cette année scolaire existe déjà pour cet établissement.')
        }
        if (input.startDate && input.endDate && input.endDate < input.startDate) {
          throw new Error('La date de fin doit être égale ou postérieure à la date de début.')
        }
        if (input.isCurrent) {
          db.schoolYearConfigurations.filter((year) => year.establishmentId === input.establishmentId).forEach((year) => { year.isCurrent = false })
        }
        const year: SchoolYearConfiguration = { id: demoId('year'), ...input, academicRegime: input.academicRegime ?? 'semestriel' }
        db.schoolYearConfigurations.push(year)
        audit('Super administrateur', 'Année scolaire créée', year.label, input.establishmentId)
        return year
      },
    ),

  setSchoolYearCurrent: (establishmentId: string, schoolYearId: string, isCurrent: boolean) =>
    run(
      async () => {
        const response = await apiClient.patch<ApiSchoolYearResponse>(`/v1/establishments/${establishmentId}/school-years/${schoolYearId}`, { is_current: isCurrent })
        return mapApiSchoolYear(response.data)
      },
      () => {
        const db = demoDb()
        const year = db.schoolYearConfigurations.find((item) => item.id === schoolYearId)
        if (!year || year.establishmentId !== establishmentId) throw new Error('Année scolaire introuvable.')
        if (isCurrent) {
          db.schoolYearConfigurations.filter((item) => item.establishmentId === year.establishmentId).forEach((item) => { item.isCurrent = false })
        }
        year.isCurrent = isCurrent
        audit('Super administrateur', isCurrent ? 'Année scolaire activée' : 'Année scolaire désactivée', year.label, year.establishmentId)
        return year
      },
    ),

  academicStructure: (establishmentId: string, schoolYearId: string) =>
    run(
      async () => {
        const response = await apiClient.get<ApiAcademicStructureCollection>(`/v1/establishments/${establishmentId}/school-years/${schoolYearId}/structure`)
        return response.data.map(mapApiAcademicStructureNode)
      },
      () => {
        const db = demoDb()
        const schoolYear = db.schoolYearConfigurations.find((year) => year.id === schoolYearId && year.establishmentId === establishmentId)
        if (!schoolYear) throw new Error('Année scolaire introuvable.')
        return db.academicStructureNodes.filter((node) => node.schoolYearId === schoolYearId)
      },
    ),

  completeAcademicStructureTemplate: (establishmentId: string, schoolYearId: string) =>
    run(
      async () => {
        const response = await apiClient.post<ApiAcademicStructureTemplateCompletionResponse>(
          `/v1/establishments/${establishmentId}/school-years/${schoolYearId}/structure/complete-template`,
        )
        return {
          createdCount: response.data.created_count,
          templateAvailable: response.data.template_available,
        }
      },
      () => ({ createdCount: 0, templateAvailable: false }),
    ),

  createAcademicStructureNode: (input: { establishmentId: string; schoolYearId: string; parentId: string | null; kind: AcademicStructureKind; label: string; position: number }) =>
    run(
      async () => {
        const response = await apiClient.post<ApiAcademicStructureResponse>(`/v1/establishments/${input.establishmentId}/school-years/${input.schoolYearId}/structure`, {
          parent_id: input.parentId,
          kind: input.kind,
          label: input.label,
          position: input.position,
        })
        return mapApiAcademicStructureNode(response.data)
      },
      () => {
        const db = demoDb()
        const year = db.schoolYearConfigurations.find((item) => item.id === input.schoolYearId && item.establishmentId === input.establishmentId)
        if (!year) throw new Error('Année scolaire introuvable.')
        if (input.parentId && !db.academicStructureNodes.some((node) => node.id === input.parentId && node.schoolYearId === input.schoolYearId && node.isActive)) {
          throw new Error('Le parent choisi doit appartenir à la même année scolaire.')
        }
        const node: AcademicStructureNode = {
          id: demoId('structure'),
          schoolYearId: input.schoolYearId,
          parentId: input.parentId,
          kind: input.kind,
          label: input.label,
          position: input.position,
          isActive: true,
        }
        db.academicStructureNodes.push(node)
        audit('Super administrateur', 'Élément pédagogique ajouté', node.label, input.schoolYearId)
        return node
      },
    ),

  setAcademicStructureNodeActive: (establishmentId: string, nodeId: string, isActive: boolean) =>
    run(
      async () => {
        const response = await apiClient.patch<ApiAcademicStructureResponse>(`/v1/establishments/${establishmentId}/academic-structure-nodes/${nodeId}`, { is_active: isActive })
        return mapApiAcademicStructureNode(response.data)
      },
      () => {
        const node = demoDb().academicStructureNodes.find((item) => item.id === nodeId)
        const year = demoDb().schoolYearConfigurations.find((item) => item.id === node?.schoolYearId)
        if (!node || year?.establishmentId !== establishmentId) throw new Error('Élément pédagogique introuvable.')
        node.isActive = isActive
        audit('Super administrateur', isActive ? 'Élément pédagogique réactivé' : 'Élément pédagogique désactivé', node.label, node.schoolYearId)
        return node
      },
    ),

  createEstablishment: (input: { organizationId: string; name: string } & EstablishmentLocationInput) =>
    run(
      async () => {
        const response = await apiClient.post<unknown>('/v1/platform/establishments', {
          organization_id: input.organizationId,
          name: input.name,
          province_id: input.province_id,
          city_id: input.city_id,
          commune_id: input.commune_id,
          quartier_id: input.quartier_id,
          locality: input.locality,
          commune_name: input.commune_name,
          quartier_name: input.quartier_name,
          address: input.address,
        })
        if (!response || typeof response !== 'object' || !('data' in response)) {
          throw new Error('La réponse reçue après la création de l’établissement est invalide.')
        }
        return mapApiEstablishment((response as ApiEstablishmentResponse).data)
      },
      (): EstablishmentSummary => {
        const db = demoDb()
        const organization = db.organizations.find((item) => item.id === input.organizationId)
        if (!organization) {
          throw new Error('Choisissez une organisation existante.')
        }
        const school: School = {
          id: demoId('sch'),
          organizationId: input.organizationId,
          name: input.name,
          shortName: input.name,
          code: `ETB-${demoId('code').slice(-6).toUpperCase()}`,
          kind: 'complexe',
          city: '',
          commune: '',
          address: '',
          phone: '',
          directorName: '',
          status: 'active',
          createdAt: db.today,
        }
        db.schools.push(school)
        audit('Super administrateur', 'Établissement créé', school.name, organization.name)
        return {
          id: school.id,
          code: school.code,
          organizationId: school.organizationId,
          organizationName: organization.name,
          name: school.name,
          timezone: null,
          matriculePrefix: null,
          profile: school.profile ?? null,
          locality: input.locality,
          communeName: input.commune_name,
          quartierName: input.quartier_name,
          address: input.address,
          createdAt: school.createdAt,
        }
      },
    ),
  saveEstablishmentProfile: (input: { establishmentId: string; schoolType?: string; administrativeStatus: string | null; managementNetwork: EstablishmentManagementNetwork | null; academicModules?: string[]; academicOptions?: Record<string, string[]>; customAcademicOptions?: Record<string, string[]> }) =>
    run(
      async () => {
        const response = await apiClient.post<ApiEstablishmentProfileResponse>(`/v1/establishments/${input.establishmentId}/profile`, {
          ...(input.schoolType ? { school_type: input.schoolType } : {}),
          administrative_status: input.administrativeStatus,
          management_network: input.managementNetwork,
          ...(input.academicModules ? {
            academic_modules: input.academicModules,
            academic_options: input.academicOptions ?? {},
            custom_academic_options: input.customAcademicOptions ?? {},
          } : {}),
        })
        return {
          schoolType: response.data.school_type,
          administrativeStatus: response.data.administrative_status,
          managementNetwork: response.data.management_network,
          academicModules: response.data.academic_modules ?? [],
          academicOptions: response.data.academic_options ?? {},
          customAcademicOptions: response.data.custom_academic_options ?? {},
        }
      },
      () => {
        const school = demoDb().schools.find((item) => item.id === input.establishmentId)
        if (!school) {
          throw new Error('Établissement introuvable.')
        }
        school.profile = {
          schoolType: input.schoolType ?? demoProfileLabel(input.academicModules ?? []),
          administrativeStatus: input.administrativeStatus,
          managementNetwork: input.managementNetwork,
          academicModules: input.academicModules ?? [],
          academicOptions: input.academicOptions ?? {},
          customAcademicOptions: input.customAcademicOptions ?? {},
        }
        audit('Responsable de l’établissement', 'Profil scolaire mis à jour', school.name, school.organizationId)
        return school.profile
      },
    ),
  schoolsWithMetrics: (organizationId?: string) =>
    run(
      async () => {
        const path = organizationId
          ? `/v1/organizations/${organizationId}/establishments`
          : '/v1/platform/establishments'
        const response = await apiClient.get<unknown>(path)
        return apiCollection<ApiEstablishment>(response, 'établissements').map(mapApiEstablishmentToSchool)
      },
      (): SchoolWithMetrics[] => {
        const db = demoDb()
        return db.schools
          .filter((s) => !organizationId || s.organizationId === organizationId)
          .map((s) => {
            const sub = db.subscriptions.find((x) => x.schoolId === s.id)
            return {
              ...s,
              metrics: schoolMetrics(s.id),
              organizationName: db.organizations.find((o) => o.id === s.organizationId)?.name ?? '',
              metricsAvailable: true,
              subscription: sub ? { ...sub, planName: db.plans.find((p) => p.id === sub.planId)?.name ?? '' } : undefined,
            }
          })
      },
      320,
    ),

  createOrganization: (input: Pick<Organization, 'name'>) =>
    run(
      async () => {
        const response = await apiClient.post<ApiOrganizationResponse>('/v1/platform/organizations', input)
        return mapApiOrganization(response.data)
      },
      (): OrganizationSummary => {
        const organization: Organization = {
          id: demoId('org'),
          name: input.name,
          kind: 'groupe',
          ownerName: '',
          city: '',
          phone: '',
          email: '',
          status: 'active',
          createdAt: demoDb().today,
        }
        demoDb().organizations.push(organization)
        audit('Super administrateur', 'Organisation créée', organization.name, 'Plateforme')
        return {
          id: organization.id,
          name: organization.name,
          schoolCount: 0,
          createdAt: organization.createdAt,
        }
      },
    ),

  createSchool: (input: Pick<School, 'organizationId' | 'name'> & EstablishmentLocationInput) =>
    run(
      async () => {
        const response = await apiClient.post<ApiEstablishmentResponse>(`/v1/organizations/${input.organizationId}/establishments`, {
          name: input.name,
          province_id: input.province_id,
          city_id: input.city_id,
          commune_id: input.commune_id,
          quartier_id: input.quartier_id,
          locality: input.locality,
          commune_name: input.commune_name,
          quartier_name: input.quartier_name,
          address: input.address,
        })
        return mapApiEstablishmentToSchool(response.data)
      },
      () => {
        const db = demoDb()
        const school: School = {
          id: demoId('sch'),
          organizationId: input.organizationId,
          name: input.name,
          shortName: input.name,
          code: `ETB-${demoId('code').slice(-6).toUpperCase()}`,
          kind: 'autre',
          city: input.locality ?? '',
          commune: input.commune_name ?? '',
          address: input.address ?? '',
          provinceId: input.province_id ?? undefined,
          cityId: input.city_id ?? undefined,
          communeId: input.commune_id ?? undefined,
          quartierId: input.quartier_id ?? undefined,
          quartier: input.quartier_name ?? '',
          locality: input.locality ?? '',
          communeName: input.commune_name ?? '',
          quartierName: input.quartier_name ?? '',
          phone: '',
          directorName: '',
          status: 'active',
          createdAt: db.today,
        }
        db.schools.push(school)
        db.subscriptions.push({
          id: demoId('sub'),
          schoolId: school.id,
          planId: 'plan-essentiel',
          status: 'essai',
          startDate: db.today,
          endDate: db.today,
        })
        audit('Administrateur', 'Établissement créé', school.name, db.organizations.find((o) => o.id === school.organizationId)?.name ?? '')
        return school
      },
    ),

  updateOrganizationEstablishment: (input: { organizationId: string; establishmentId: string; name: string } & EstablishmentLocationInput) =>
    run(
      async () => {
        const response = await apiClient.patch<ApiEstablishmentResponse>(`/v1/organizations/${input.organizationId}/establishments/${input.establishmentId}`, {
          name: input.name,
          province_id: input.province_id,
          city_id: input.city_id,
          commune_id: input.commune_id,
          quartier_id: input.quartier_id,
          locality: input.locality,
          commune_name: input.commune_name,
          quartier_name: input.quartier_name,
          address: input.address,
        })
        return mapApiEstablishmentToSchool(response.data)
      },
      () => updateDemoEstablishment(input),
    ),

  updateEstablishmentDetails: (input: {
    establishmentId: string
    name: string
    directorName?: string | null
    directorUserId?: string | null
    phone?: string | null
    phoneSecondary?: string | null
    email?: string | null
    motto?: string | null
    educationAuthority?: string | null
    approvalNumber?: string | null
    secopeNumber?: string | null
    statutoryTutelle?: string | null
    network?: EstablishmentManagementNetwork | null
    educationDivision?: string | null
    healthZone?: string | null
  } & EstablishmentLocationInput) =>
    run(
      async () => {
        const response = await apiClient.patch<ApiEstablishmentResponse>(`/v1/establishments/${input.establishmentId}`, {
          name: input.name,
          province_id: input.province_id,
          city_id: input.city_id,
          commune_id: input.commune_id,
          quartier_id: input.quartier_id,
          locality: input.locality,
          commune_name: input.commune_name,
          quartier_name: input.quartier_name,
          address: input.address,
          directeur_nom: input.directorName ?? null,
          directeur_user_id: input.directorUserId || null,
          telephone: input.phone ?? null,
          telephone_secondaire: input.phoneSecondary ?? null,
          email: input.email ?? null,
          devise_slogan: input.motto ?? null,
          statut_tutelle: input.statutoryTutelle ?? null,
          reseau: input.network ?? null,
          proved_sous_division: input.educationDivision ?? null,
          zone_sante: input.healthZone ?? null,
          education_authority: input.educationAuthority ?? null,
          approval_number: input.approvalNumber ?? null,
          secope_number: input.secopeNumber ?? null,
          numero_agrement: input.approvalNumber ?? null,
          code_secope: input.secopeNumber ?? null,
        })
        return mapApiEstablishmentToSchool(response.data)
      },
      () => updateDemoEstablishment(input),
    ),

  establishmentDirectorCandidates: (establishmentId: string) =>
    run(
      async () => {
        const response = await apiClient.get<{ data: EstablishmentDirectorCandidate[] }>(`/v1/establishments/${establishmentId}/director-candidates`)
        return response.data
      },
      () => demoDb().users
        .filter((user) => user.memberships.some((membership) => membership.scope === 'organization' || (membership.scope === 'school' && membership.scopeId === establishmentId)))
        .map((user) => ({ id: user.id, name: user.name, email: user.email ?? null, phone: user.phone ?? null }))
        .sort((left, right) => left.name.localeCompare(right.name, 'fr')),
    ),

  uploadEstablishmentLogo: (establishmentId: string, file: File) =>
    run(
      async () => {
        const body = new FormData()
        body.append('logo', file)
        const response = await apiClient.post<ApiEstablishmentResponse>(`/v1/establishments/${establishmentId}/logo`, body)
        return mapApiEstablishmentToSchool(response.data)
      },
      () => {
        const school = demoDb().schools.find((item) => item.id === establishmentId)
        if (!school) throw new Error('Établissement introuvable.')
        if (school.logoUrl?.startsWith('blob:')) URL.revokeObjectURL(school.logoUrl)
        school.logoUrl = URL.createObjectURL(file)
        return school
      },
    ),

  deleteEstablishmentLogo: (establishmentId: string) =>
    run(
      async () => {
        const response = await apiClient.delete<ApiEstablishmentResponse>(`/v1/establishments/${establishmentId}/logo`)
        return mapApiEstablishmentToSchool(response.data)
      },
      () => {
        const school = demoDb().schools.find((item) => item.id === establishmentId)
        if (!school) throw new Error('Établissement introuvable.')
        if (school.logoUrl?.startsWith('blob:')) URL.revokeObjectURL(school.logoUrl)
        school.logoUrl = null
        return school
      },
    ),

  uploadEstablishmentSeal: (establishmentId: string, file: File) =>
    run(
      async () => {
        const body = new FormData()
        body.append('cachet_signature', file)
        const response = await apiClient.post<ApiEstablishmentResponse>(`/v1/establishments/${establishmentId}/official-seal`, body)
        return mapApiEstablishmentToSchool(response.data)
      },
      () => {
        const school = demoDb().schools.find((item) => item.id === establishmentId)
        if (!school) throw new Error('Établissement introuvable.')
        if (school.sealUrl?.startsWith('blob:')) URL.revokeObjectURL(school.sealUrl)
        school.sealUrl = URL.createObjectURL(file)
        return school
      },
    ),

  deleteEstablishmentSeal: (establishmentId: string) =>
    run(
      async () => {
        const response = await apiClient.delete<ApiEstablishmentResponse>(`/v1/establishments/${establishmentId}/official-seal`)
        return mapApiEstablishmentToSchool(response.data)
      },
      () => {
        const school = demoDb().schools.find((item) => item.id === establishmentId)
        if (!school) throw new Error('Établissement introuvable.')
        if (school.sealUrl?.startsWith('blob:')) URL.revokeObjectURL(school.sealUrl)
        school.sealUrl = null
        return school
      },
    ),

  setSchoolStatus: (schoolId: string, status: School['status']) =>
    run(
      () => apiClient.patch<School>(`/platform/schools/${schoolId}`, { status }),
      () => {
        const school = demoDb().schools.find((s) => s.id === schoolId)!
        school.status = status
        audit('Super administrateur', status === 'active' ? 'Établissement réactivé' : 'Établissement suspendu', school.name, 'Plateforme')
        return school
      },
    ),

  plans: () => run(() => apiClient.get<Plan[]>('/platform/plans'), () => demoDb().plans),

  subscriptions: () =>
    run(
      () => apiClient.get<(Subscription & { schoolName: string; organizationName: string })[]>('/platform/subscriptions'),
      () => {
        const db = demoDb()
        return db.subscriptions.map((s) => {
          const school = db.schools.find((x) => x.id === s.schoolId)
          return { ...s, schoolName: school?.name ?? '', organizationName: db.organizations.find((o) => o.id === school?.organizationId)?.name ?? '' }
        })
      },
    ),

  changePlan: (subscriptionId: string, planId: string) =>
    run(
      () => apiClient.patch<Subscription>(`/platform/subscriptions/${subscriptionId}`, { plan_id: planId }),
      () => {
        const db = demoDb()
        const sub = db.subscriptions.find((s) => s.id === subscriptionId)!
        sub.planId = planId
        audit('Super administrateur', 'Abonnement modifié', `${db.schools.find((s) => s.id === sub.schoolId)?.shortName} → ${db.plans.find((p) => p.id === planId)?.name}`, 'Plateforme')
        return sub
      },
    ),

  invoices: (organizationId?: string) =>
    run(
      () => apiClient.get<(PlatformInvoice & { schoolName: string; organizationName: string })[]>('/platform/invoices', { query: { organization_id: organizationId } }),
      () => {
        const db = demoDb()
        return db.platformInvoices
          .filter((i) => !organizationId || i.organizationId === organizationId)
          .map((i) => ({ ...i, schoolName: db.schools.find((s) => s.id === i.schoolId)?.shortName ?? '', organizationName: db.organizations.find((o) => o.id === i.organizationId)?.name ?? '' }))
          .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt))
      },
    ),

  platformPayments: (organizationId?: string) =>
    run(
      () => apiClient.get<(PlatformPayment & { organizationName: string })[]>('/platform/payments', { query: { organization_id: organizationId } }),
      () => {
        const db = demoDb()
        return db.platformPayments
          .filter((p) => !organizationId || p.organizationId === organizationId)
          .map((p) => ({ ...p, organizationName: db.organizations.find((o) => o.id === p.organizationId)?.name ?? '' }))
          .sort((a, b) => b.date.localeCompare(a.date))
      },
    ),

  /** Records a global payment from an organization and allocates it to invoices (oldest first unless explicit) */
  recordPlatformPayment: (input: { organizationId: string; amount: number; method: PlatformPayment['method']; reference: string }) =>
    run(
      () => apiClient.post<PlatformPayment>('/platform/payments', input),
      () => {
        const db = demoDb()
        if (!(input.amount > 0)) throw new Error('Le montant doit être supérieur à zéro.')
        let remaining = input.amount
        const allocations: PlatformPayment['allocations'] = []
        const open = db.platformInvoices
          .filter((i) => i.organizationId === input.organizationId && i.paidAmount < i.amount && i.status !== 'annulee')
          .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
        for (const inv of open) {
          if (remaining <= 0) break
          const part = Math.min(remaining, inv.amount - inv.paidAmount)
          inv.paidAmount += part
          inv.status = inv.paidAmount >= inv.amount ? 'payee' : 'partiellement_payee'
          allocations.push({ invoiceId: inv.id, amount: part })
          remaining -= part
        }
        if (allocations.length === 0) throw new Error('Aucune facture ouverte à régler pour cette organisation.')
        const payment: PlatformPayment = { id: demoId('pp'), organizationId: input.organizationId, amount: input.amount - remaining, currency: 'USD', method: input.method, reference: input.reference, date: db.today, allocations }
        db.platformPayments.push(payment)
        audit('Super administrateur', 'Paiement BOTANGI enregistré', `${payment.amount} USD — ${input.reference}`, db.organizations.find((o) => o.id === input.organizationId)?.name ?? '')
        return payment
      },
    ),

  auditLogs: () => run(() => apiClient.get<AuditLog[]>('/platform/audit-logs'), () => demoDb().auditLogs),

  roles: (organizationId?: string) =>
    run(
      async () => {
        const url = organizationId
          ? `/v1/organizations/${organizationId}/user-roles`
          : '/v1/platform/roles'
        const response = await apiClient.get<unknown>(url)
        return apiCollection<ApiRole>(response, 'rôles').map(mapApiRole)
      },
      () => DEMO_ROLES.filter((role) => organizationId ? role.scope !== 'platform' : role.scope === 'platform'),
    ),

  establishmentRoles: (establishmentId: string) =>
    run(
      async () => {
        const response = await apiClient.get<unknown>(`/v1/establishments/${establishmentId}/user-roles`)
        return apiCollection<ApiRole>(response, 'rôles de l’établissement').map(mapApiRole)
      },
      () => DEMO_ROLES.filter((role) => role.scope === 'school'),
    ),

  users: (organizationId?: string) =>
    run(
      async () => {
        const url = organizationId
          ? `/v1/organizations/${organizationId}/users`
          : '/v1/platform/users'
        const response = await apiClient.get<unknown>(url)
        return apiCollection<ApiPlatformUser>(response, 'utilisateurs').map(mapApiPlatformUser)
      },
      () => {
        const db = demoDb()
        const orgSchoolIds = organizationId ? db.schools.filter((s) => s.organizationId === organizationId).map((s) => s.id) : null
        return db.users
          .map((user) => ({
            ...user,
            memberships: user.memberships.filter((membership) => organizationId
              ? membership.scopeId === organizationId || (membership.scopeId !== null && orgSchoolIds?.includes(membership.scopeId))
              : membership.scope === 'platform'),
          }))
          .filter((user) => user.memberships.length > 0)
          .map((u) => {
            const m = u.memberships[0]
            const contextLabel =
              m.scope === 'platform'
                ? 'Plateforme BOTANGI'
                : m.scope === 'organization'
                  ? db.organizations.find((o) => o.id === m.scopeId)?.name ?? ''
                  : m.scope === 'school'
                    ? db.schools.find((s) => s.id === m.scopeId)?.name ?? ''
                    : 'Compte parent global'
            return { ...u, contextLabel, roleLabel: DEMO_ROLES.find((r) => r.id === m.roleId)?.label ?? m.roleId }
          })
      },
    ),

  establishmentUsers: (establishmentId: string) =>
    run(
      async () => {
        const response = await apiClient.get<unknown>(`/v1/establishments/${establishmentId}/users`)
        return apiCollection<ApiPlatformUser>(response, 'utilisateurs de l’établissement').map(mapApiPlatformUser)
      },
      () => demoDb().users
        .map((user) => ({
          ...user,
          memberships: user.memberships.filter((membership) => membership.scope === 'school' && membership.scopeId === establishmentId),
        }))
        .filter((user) => user.memberships.length > 0)
        .map((user) => ({
          ...user,
          contextLabel: demoDb().schools.find((school) => school.id === establishmentId)?.name ?? '',
          roleLabel: user.memberships.map((membership) => DEMO_ROLES.find((role) => role.id === membership.roleId)?.label ?? membership.roleId).join(', '),
        })),
    ),

  establishmentTeacherCandidates: (establishmentId: string) =>
    run(
      async () => {
        const response = await apiClient.get<{ data: EstablishmentTeacherCandidate[] }>(`/v1/establishments/${establishmentId}/teacher-candidates`)
        return response.data
      },
      () => [],
    ),

  inviteEstablishmentUser: (input: { establishmentId: string; name: string; email?: string; phone?: string; roleId: string; staffMemberId?: string }) =>
    run(
      async () => {
        const response = await apiClient.post<{
          data: ApiPlatformUser
          message: string
          invitation_sent: boolean
          invitation_logged: boolean
          manual_code: string | null
        }>(`/v1/establishments/${input.establishmentId}/users/invitations`, {
          name: input.name,
          email: input.email?.trim() || undefined,
          phone: input.phone?.trim() || undefined,
          role_id: input.roleId,
          staff_member_id: input.staffMemberId,
        })

        return {
          user: mapApiPlatformUser(response.data),
          message: response.message,
          invitationSent: response.invitation_sent,
          invitationLogged: response.invitation_logged,
          manualCode: response.manual_code,
          created: response.data.created ?? false,
        }
      },
      () => {
        const db = demoDb()
        const role = DEMO_ROLES.find((item) => item.id === input.roleId && item.scope === 'school')
        if (!role) throw new Error('Choisissez un rôle de cet établissement.')
        const existing = db.users.find((user) => Boolean(input.email && user.email?.toLowerCase() === input.email.toLowerCase()) || Boolean(input.phone && user.phone === input.phone))
        if (existing?.memberships.some((membership) => membership.scope === 'school' && membership.scopeId === input.establishmentId && membership.roleId === role.id)) {
          throw new Error('Cet utilisateur possède déjà ce rôle dans cet établissement.')
        }
        if (existing) {
          existing.memberships.push({ scope: 'school', scopeId: input.establishmentId, roleId: role.id })
          return {
            user: {
              ...existing,
              contextLabel: demoDb().schools.find((school) => school.id === input.establishmentId)?.name ?? '',
              roleLabel: role.label,
            },
            message: 'Rôle attribué au compte existant.', invitationSent: false, invitationLogged: false, manualCode: null, created: false,
          }
        }
        const user: User = {
          id: demoId('u'),
          name: input.name,
          email: input.email?.trim() || null,
          phone: input.phone?.trim() || undefined,
          status: 'actif',
          memberships: [{ scope: 'school', scopeId: input.establishmentId, roleId: role.id }],
        }
        db.users.push(user)
        return {
          user: {
            ...user,
            contextLabel: db.schools.find((school) => school.id === input.establishmentId)?.name ?? '',
            roleLabel: role.label,
          },
          message: 'Invitation simulée en mode démonstration.', invitationSent: true, invitationLogged: false, manualCode: null, created: true,
        }
      },
    ),

  updateEstablishmentUserRole: (input: { establishmentId: string; userId: string; roleId: string; staffMemberId?: string }) =>
    run(
      async () => {
        const response = await apiClient.patch<{ data: ApiPlatformUser; message: string }>(`/v1/establishments/${input.establishmentId}/users/${input.userId}/role`, {
          role_id: input.roleId,
          staff_member_id: input.staffMemberId,
        })
        return { user: mapApiPlatformUser(response.data), message: response.message }
      },
      () => {
        const user = demoDb().users.find((item) => item.id === input.userId)
        const role = DEMO_ROLES.find((item) => item.id === input.roleId && item.scope === 'school')
        if (!user || !role) throw new Error('Utilisateur ou rôle introuvable.')
        const membership = user.memberships.find((item) => item.scope === 'school' && item.scopeId === input.establishmentId)
        if (!membership) throw new Error('Cet utilisateur ne travaille pas dans cet établissement.')
        membership.roleId = role.id
        membership.staffMemberId = input.staffMemberId ?? null
        return { user: { ...user, contextLabel: demoDb().schools.find((school) => school.id === input.establishmentId)?.name ?? '', roleLabel: role.label }, message: 'Rôle modifié.' }
      },
    ),

  resendEstablishmentInvitation: (input: { establishmentId: string; userId: string }) =>
    run(
      async () => {
        const response = await apiClient.post<{
          invitation_sent: boolean
          invitation_logged: boolean
          invitation_pending: boolean
          manual_code: string | null
          message: string
        }>(`/v1/establishments/${input.establishmentId}/users/${input.userId}/invitations/resend`)
        return {
          invitationSent: response.invitation_sent,
          invitationLogged: response.invitation_logged,
          manualCode: response.manual_code,
          invitationPending: response.invitation_pending,
          message: response.message,
        }
      },
      () => ({ invitationSent: false, invitationLogged: false, invitationPending: false, manualCode: null, message: 'Le mode démonstration ne génère pas de lien réel.' }),
    ),

  inviteUser: (input: { organizationId: string; name: string; email?: string; phone?: string; roleId: string; scope: 'organization' | 'school'; scopeId: string }) =>
    run(
      async () => {
        const response = await apiClient.post<{
          data: ApiPlatformUser
          message: string
          invitation_sent: boolean
          invitation_logged: boolean
          manual_code: string | null
        }>(`/v1/organizations/${input.organizationId}/users/invitations`, {
          name: input.name,
          email: input.email?.trim() || undefined,
          phone: input.phone?.trim() || undefined,
          role_id: input.roleId,
          scope: input.scope === 'school' ? 'establishment' : 'organization',
          scope_id: input.scopeId,
        })

        return {
          user: mapApiPlatformUser(response.data),
          message: response.message,
          invitationSent: response.invitation_sent,
          invitationLogged: response.invitation_logged,
          manualCode: response.manual_code,
          created: response.data.created ?? false,
        }
      },
      () => {
        const db = demoDb()
        const existingUser = db.users.find((user) => Boolean(input.email && user.email?.toLowerCase() === input.email.toLowerCase()) || Boolean(input.phone && user.phone === input.phone))
        const role = DEMO_ROLES.find((item) => item.id === input.roleId && item.scope === input.scope)
        if (!role) throw new Error('Choisissez un rôle correspondant au contexte.')
        if (input.scope === 'school' && !db.schools.some((school) => school.id === input.scopeId && school.organizationId === input.organizationId)) throw new Error('Établissement introuvable dans cette organisation.')
        if (input.scope === 'organization' && input.scopeId !== input.organizationId) throw new Error('Organisation introuvable.')
        if (existingUser?.memberships.some((membership) => membership.scope === input.scope && membership.scopeId === input.scopeId && membership.roleId === role.id)) {
          throw new Error('Cet utilisateur possède déjà ce rôle dans ce contexte.')
        }
        if (existingUser) {
          existingUser.memberships.push({ scope: input.scope, scopeId: input.scopeId, roleId: role.id })
          audit('Responsable d’organisation', 'Rôle attribué', `${role.label} — ${input.email ?? input.phone}`, input.organizationId)
          const contextLabel = input.scope === 'school'
            ? db.schools.find((school) => school.id === input.scopeId)?.name ?? ''
            : db.organizations.find((organization) => organization.id === input.scopeId)?.name ?? ''
          return {
            user: { ...existingUser, contextLabel, roleLabel: role.label },
            message: 'Rôle attribué au compte existant.', invitationSent: false, invitationLogged: false, manualCode: null, created: false,
          }
        }
        const user: User = { id: demoId('u'), name: input.name, email: input.email?.trim() || null, phone: input.phone?.trim(), memberships: [{ scope: input.scope, scopeId: input.scopeId, roleId: input.roleId }], status: 'actif' }
        db.users.push(user)
        audit('Propriétaire', 'Responsable désigné', `${input.name} (${DEMO_ROLES.find((r) => r.id === input.roleId)?.label})`, db.schools.find((s) => s.id === input.scopeId)?.name ?? db.organizations.find((o) => o.id === input.scopeId)?.name ?? '')
        const contextLabel = input.scope === 'school'
          ? db.schools.find((school) => school.id === input.scopeId)?.name ?? ''
          : db.organizations.find((organization) => organization.id === input.scopeId)?.name ?? ''
        return {
          user: { ...user, contextLabel, roleLabel: role.label },
          message: 'Invitation simulée en mode démonstration.', invitationSent: true, invitationLogged: false, manualCode: null, created: true,
        }
      },
    ),

  resendOrganizationInvitation: (input: { organizationId: string; userId: string }) =>
    run(
      async () => {
        const response = await apiClient.post<{
          invitation_sent: boolean
          invitation_logged: boolean
          invitation_pending: boolean
          manual_code: string | null
          message: string
        }>(`/v1/organizations/${input.organizationId}/users/${input.userId}/invitations/resend`)
        return {
          invitationSent: response.invitation_sent,
          invitationLogged: response.invitation_logged,
          manualCode: response.manual_code,
          invitationPending: response.invitation_pending,
          message: response.message,
        }
      },
      () => ({ invitationSent: false, invitationLogged: false, invitationPending: false, manualCode: null, message: 'Le mode démonstration ne génère pas de lien réel.' }),
    ),
}
