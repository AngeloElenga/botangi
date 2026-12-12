import { apiClient } from '@/lib/api/client'
import { run } from '@/lib/api/run'
import { demoDb, demoId, nowIso } from '@/lib/demo/db'
import { schoolMetrics, type SchoolMetrics } from '@/lib/demo/metrics'
import { DEMO_ROLES } from '@/lib/demo/roles'
import type { AcademicStructureKind, AcademicStructureNode, AuditLog, EstablishmentManagementNetwork, EstablishmentProfileOption, EstablishmentProfileOptionField, Organization, Plan, PlatformInvoice, PlatformPayment, Role, School, SchoolYearConfiguration, Subscription, User } from '@/types/domain'

export interface OrganizationSummary {
  id: string
  name: string
  schoolCount: number
  createdAt: string
  status?: Organization['status']
  outstandingInvoices?: number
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
  email: string
  status: 'actif' | 'desactive'
  context_label: string
  role_label: string
  memberships: { scope: 'platform' | 'organization' | 'school'; scope_id: string | null; role_id: string }[]
}

function mapApiPlatformUser(user: ApiPlatformUser): User & { contextLabel: string; roleLabel: string } {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    status: user.status,
    contextLabel: user.context_label,
    roleLabel: user.role_label,
    memberships: user.memberships.map((membership) => ({
      scope: membership.scope,
      scopeId: membership.scope_id,
      roleId: membership.role_id,
    })),
  }
}

export interface EstablishmentSummary {
  id: string
  organizationId: string
  organizationName: string
  name: string
  timezone: string | null
  matriculePrefix: string | null
  profile: { schoolType: string; administrativeStatus: string | null; managementNetwork: EstablishmentManagementNetwork | null } | null
  createdAt: string
}

interface ApiEstablishmentProfile {
  school_type: string
  administrative_status: string | null
  management_network: EstablishmentManagementNetwork | null
}

interface ApiEstablishment {
  id: string
  organization_id: string
  organization_name: string
  name: string
  timezone: string | null
  matricule_prefix: string | null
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
    valid_from: string | null
    valid_until: string | null
  }
}

interface ApiEstablishmentCollection {
  data: ApiEstablishment[]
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

function mapApiEstablishment(establishment: ApiEstablishment): EstablishmentSummary {
  return {
    id: establishment.id,
    organizationId: establishment.organization_id,
    organizationName: establishment.organization_name,
    name: establishment.name,
    timezone: establishment.timezone,
    matriculePrefix: establishment.matricule_prefix,
    profile: establishment.profile ? {
      schoolType: establishment.profile.school_type,
      administrativeStatus: establishment.profile.administrative_status,
      managementNetwork: establishment.profile.management_network,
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
  subscription?: Subscription & { planName: string }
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
        const response = await apiClient.get<ApiEstablishmentCollection>('/v1/platform/establishments')
        return response.data.map(mapApiEstablishment)
      },
      (): EstablishmentSummary[] => {
        const db = demoDb()
        return db.schools.map((school) => ({
          id: school.id,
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

  establishmentProfileOptions: () =>
    run(
      async () => {
        const response = await apiClient.get<ApiEstablishmentProfileOptionCollection>('/v1/platform/establishment-profile-options')
        return response.data.map(mapApiEstablishmentProfileOption)
      },
      () => demoDb().establishmentProfileOptions,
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

  createSchoolYear: (input: { establishmentId: string; label: string; startDate: string | null; endDate: string | null; isCurrent: boolean }) =>
    run(
      async () => {
        const response = await apiClient.post<ApiSchoolYearResponse>(`/v1/establishments/${input.establishmentId}/school-years`, {
          label: input.label,
          start_date: input.startDate,
          end_date: input.endDate,
          is_current: input.isCurrent,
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
        const year: SchoolYearConfiguration = { id: demoId('year'), ...input }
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

  createEstablishment: (input: { organizationId: string; name: string; matriculePrefix: string }) =>
    run(
      async () => {
        const response = await apiClient.post<ApiEstablishmentResponse>('/v1/platform/establishments', {
          organization_id: input.organizationId,
          name: input.name,
          matricule_prefix: input.matriculePrefix,
        })
        return mapApiEstablishment(response.data)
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
          code: input.matriculePrefix,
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
          organizationId: school.organizationId,
          organizationName: organization.name,
          name: school.name,
          timezone: null,
          matriculePrefix: input.matriculePrefix,
          profile: school.profile ?? null,
          createdAt: school.createdAt,
        }
      },
    ),
  saveEstablishmentProfile: (input: { establishmentId: string; schoolType: string; administrativeStatus: string | null; managementNetwork: EstablishmentManagementNetwork | null }) =>
    run(
      async () => {
        const response = await apiClient.post<ApiEstablishmentProfileResponse>('/v1/platform/establishment-profiles', {
          establishment_id: input.establishmentId,
          school_type: input.schoolType,
          administrative_status: input.administrativeStatus,
          management_network: input.managementNetwork,
        })
        return {
          schoolType: response.data.school_type,
          administrativeStatus: response.data.administrative_status,
          managementNetwork: response.data.management_network,
        }
      },
      () => {
        const school = demoDb().schools.find((item) => item.id === input.establishmentId)
        if (!school) {
          throw new Error('Établissement introuvable.')
        }
        school.profile = {
          schoolType: input.schoolType,
          administrativeStatus: input.administrativeStatus,
          managementNetwork: input.managementNetwork,
        }
        audit('Super administrateur', 'Profil scolaire mis à jour', school.name, 'Plateforme')
        return school.profile
      },
    ),
  schoolsWithMetrics: (organizationId?: string) =>
    run(
      () => apiClient.get<SchoolWithMetrics[]>('/platform/schools', { query: { organization_id: organizationId, include: 'metrics' } }),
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

  createSchool: (input: Pick<School, 'organizationId' | 'name' | 'shortName' | 'code' | 'kind' | 'city' | 'commune' | 'address' | 'phone' | 'directorName'>) =>
    run(
      () => apiClient.post<School>(`/organizations/${input.organizationId}/schools`, input),
      () => {
        const db = demoDb()
        if (db.schools.some((s) => s.code.toLowerCase() === input.code.toLowerCase())) throw new Error('Ce code établissement est déjà utilisé.')
        const school: School = { ...input, id: demoId('sch'), status: 'active', createdAt: db.today }
        db.schools.push(school)
        db.subscriptions.push({ id: demoId('sub'), schoolId: school.id, planId: 'plan-essentiel', status: 'essai', startDate: db.today, endDate: db.today })
        audit('Administrateur', 'Établissement créé', school.name, db.organizations.find((o) => o.id === school.organizationId)?.name ?? '')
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

  roles: () =>
    run(
      async () => {
        const response = await apiClient.get<{ data: Role[] }>('/v1/platform/roles')
        return response.data
      },
      () => DEMO_ROLES,
    ),

  users: (organizationId?: string) =>
    run(
      async () => {
        const response = await apiClient.get<{ data: ApiPlatformUser[] }>('/v1/platform/users', { query: { organization_id: organizationId } })
        return response.data.map(mapApiPlatformUser)
      },
      () => {
        const db = demoDb()
        const orgSchoolIds = organizationId ? db.schools.filter((s) => s.organizationId === organizationId).map((s) => s.id) : null
        return db.users
          .filter((u) => !orgSchoolIds || u.memberships.some((m) => m.scopeId === organizationId || (m.scopeId && orgSchoolIds.includes(m.scopeId))))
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

  assignUser: (input: { name: string; email: string; password: string; passwordConfirmation: string; roleId: string; scope: 'organization' | 'school'; scopeId: string }) =>
    run(
      async () => {
        const response = await apiClient.post<{ data: ApiPlatformUser }>('/v1/platform/users', {
          name: input.name,
          email: input.email,
          password: input.password.trim() || null,
          password_confirmation: input.passwordConfirmation.trim() || null,
          role_id: input.roleId,
          scope: input.scope === 'school' ? 'establishment' : 'organization',
          scope_id: input.scopeId,
        })
        return mapApiPlatformUser(response.data)
      },
      () => {
        const db = demoDb()
        const email = input.email.trim().toLowerCase()
        const user = db.users.find((item) => item.email.toLowerCase() === email)
        const role = DEMO_ROLES.find((item) => item.id === input.roleId && item.scope === input.scope)
        if (!role) throw new Error('Choisissez un rôle correspondant au contexte.')
        if (input.scope === 'school' && !db.schools.some((school) => school.id === input.scopeId)) throw new Error('Établissement introuvable.')
        if (input.scope === 'organization' && !db.organizations.some((organization) => organization.id === input.scopeId)) throw new Error('Organisation introuvable.')
        if (user) {
          if (user.memberships.some((membership) => membership.scope === input.scope && membership.scopeId === input.scopeId && membership.roleId === role.id)) {
            throw new Error('Cet utilisateur possède déjà ce rôle dans ce contexte.')
          }
          user.memberships.push({ scope: input.scope, scopeId: input.scopeId, roleId: role.id })
        } else {
          if (input.password.length < 12) throw new Error('Le mot de passe initial doit contenir au moins 12 caractères.')
          db.users.push({
            id: demoId('u'),
            name: input.name.trim(),
            email,
            memberships: [{ scope: input.scope, scopeId: input.scopeId, roleId: role.id }],
            status: 'actif',
          })
        }
        const actor = user?.name ?? input.name.trim()
        audit(actor, 'Rôle attribué', `${role.label} — ${email}`, input.scope === 'school'
          ? db.schools.find((school) => school.id === input.scopeId)?.name ?? ''
          : db.organizations.find((organization) => organization.id === input.scopeId)?.name ?? '')
        return user ?? db.users[db.users.length - 1]
      },
    ),

  inviteUser: (input: { name: string; email: string; roleId: string; scope: 'organization' | 'school'; scopeId: string }) =>
    run(
      () => apiClient.post<User>('/users/invitations', input),
      () => {
        const db = demoDb()
        if (db.users.some((u) => u.email.toLowerCase() === input.email.toLowerCase())) throw new Error('Un compte existe déjà avec cette adresse e-mail.')
        const user: User = { id: demoId('u'), name: input.name, email: input.email, memberships: [{ scope: input.scope, scopeId: input.scopeId, roleId: input.roleId }], status: 'actif' }
        db.users.push(user)
        audit('Propriétaire', 'Responsable désigné', `${input.name} (${DEMO_ROLES.find((r) => r.id === input.roleId)?.label})`, db.schools.find((s) => s.id === input.scopeId)?.name ?? db.organizations.find((o) => o.id === input.scopeId)?.name ?? '')
        return user
      },
    ),
}
