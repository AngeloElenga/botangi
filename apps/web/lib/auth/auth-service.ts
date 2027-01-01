import { apiClient, ApiError } from '@/lib/api/client'
import { IS_DEMO } from '@/lib/config/env'
import { demoDb, demoDelay } from '@/lib/demo/db'
import { DEMO_ROLES } from '@/lib/demo/roles'
import type { EstablishmentManagementNetwork, Organization, Role, School, Scope, User } from '@/types/domain'

export interface SessionPayload {
  user: User
  roles: Role[]
  organizations: Organization[]
  schools: School[]
  guardianId: string | null
}

type ApiScope = 'platform' | 'organization' | 'establishment' | 'guardian'

interface ApiSessionOrganization {
  id: string
  name: string
  created_at: string
}

interface ApiSessionSchool {
  id: string
  code: string | null
  organization_id: string
  name: string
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
  created_at: string
  profile: { school_type: string; administrative_status: string | null; management_network: EstablishmentManagementNetwork | null; academic_modules?: string[]; academic_options?: Record<string, string[]>; custom_academic_options?: Record<string, string[]> } | null
}

interface ApiSessionResponse {
  data: {
    user: {
      id: string
      name: string
      email: string | null
      phone?: string | null
      status: 'active' | 'disabled'
      memberships: Array<{
        scope: ApiScope
        scope_id: string | null
        role_id: string
      }>
    }
    organizations: ApiSessionOrganization[]
    schools: ApiSessionSchool[]
    roles: Array<{
      id: string
      code: string
      name: string
      scope: ApiScope
      description: string | null
      permissions: string[]
    }>
  }
}

const DEMO_PASSWORD = 'botangi2026'
const DEMO_SESSION_KEY = 'botangi.demo.session'

function mapApiScope(scope: ApiScope): Scope {
  return scope === 'establishment' ? 'school' : scope
}

function mapApiSession(response: ApiSessionResponse): SessionPayload {
  const { user, roles } = response.data

  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone ?? undefined,
      status: user.status === 'active' ? 'actif' : 'desactive',
      memberships: user.memberships.map((membership) => ({
        scope: mapApiScope(membership.scope),
        scopeId: membership.scope_id,
        roleId: membership.role_id,
      })),
    },
    roles: roles.map((role) => ({
      id: role.id,
      label: role.name,
      scope: mapApiScope(role.scope),
      description: role.description ?? '',
      permissions: role.permissions,
    })),
    organizations: response.data.organizations.map((organization) => ({
      id: organization.id,
      name: organization.name,
      kind: 'autre',
      ownerName: '',
      city: '',
      phone: '',
      email: '',
      status: 'active',
      createdAt: organization.created_at,
    })),
    schools: response.data.schools.map((school) => ({
      id: school.id,
      organizationId: school.organization_id,
      name: school.name,
      shortName: school.name,
      code: school.code ?? school.matricule_prefix ?? `ETB${school.id}`,
      kind: 'autre',
      province: school.province ?? '',
      provinceId: school.province_id ?? undefined,
      city: school.city ?? school.locality ?? '',
      cityId: school.city_id ?? undefined,
      commune: school.commune ?? school.commune_name ?? '',
      communeId: school.commune_id ?? undefined,
      quartier: school.quartier ?? school.quartier_name ?? '',
      quartierId: school.quartier_id ?? undefined,
      locality: school.locality ?? '',
      communeName: school.commune_name ?? '',
      quartierName: school.quartier_name ?? '',
      address: school.address ?? '',
      logoUrl: school.logo_url ?? null,
      motto: school.devise_slogan ?? school.motto ?? null,
      educationAuthority: school.education_authority ?? null,
      approvalNumber: school.numero_agrement ?? school.approval_number ?? null,
      secopeNumber: school.code_secope ?? school.secope_number ?? null,
      phone: school.telephone ?? '',
      phoneSecondary: school.telephone_secondaire ?? null,
      email: school.email ?? null,
      directorName: school.directeur_nom ?? '',
      directorUserId: school.directeur_user_id ?? null,
      statutoryTutelle: school.statut_tutelle ?? school.profile?.administrative_status ?? null,
      network: school.reseau ?? school.profile?.management_network ?? null,
      educationDivision: school.proved_sous_division ?? null,
      healthZone: school.zone_sante ?? null,
      sealUrl: school.cachet_signature_url ?? null,
      status: 'active',
      profile: school.profile ? {
        schoolType: school.profile.school_type,
        administrativeStatus: school.profile.administrative_status,
        managementNetwork: school.profile.management_network,
        academicModules: school.profile.academic_modules ?? [],
        academicOptions: school.profile.academic_options ?? {},
        customAcademicOptions: school.profile.custom_academic_options ?? {},
      } : undefined,
      createdAt: school.created_at,
    })),
    guardianId: user.memberships.find((membership) => membership.scope === 'guardian')?.scope_id ?? null,
  }
}

function buildDemoSession(userId: string): SessionPayload | null {
  const db = demoDb()
  const user = db.users.find((u) => u.id === userId)
  if (!user) return null
  const orgIds = new Set<string>()
  const schoolIds = new Set<string>()
  let guardianId: string | null = null
  const isPlatform = user.memberships.some((m) => m.scope === 'platform')
  for (const m of user.memberships) {
    if (m.scope === 'organization' && m.scopeId) {
      orgIds.add(m.scopeId)
      db.schools.filter((s) => s.organizationId === m.scopeId).forEach((s) => schoolIds.add(s.id))
    }
    if (m.scope === 'school' && m.scopeId) schoolIds.add(m.scopeId)
    if (m.scope === 'guardian') guardianId = m.scopeId
  }
  return {
    user,
    roles: DEMO_ROLES.filter((r) => user.memberships.some((m) => m.roleId === r.id)),
    organizations: isPlatform ? db.organizations : db.organizations.filter((o) => orgIds.has(o.id)),
    schools: isPlatform ? [] : db.schools.filter((s) => schoolIds.has(s.id)),
    guardianId,
  }
}

export const authService = {
  async me(): Promise<SessionPayload | null> {
    if (IS_DEMO) {
      if (typeof window === 'undefined') return null
      const id = window.sessionStorage.getItem(DEMO_SESSION_KEY)
      return id ? buildDemoSession(id) : null
    }
    try {
      const response = await apiClient.get<ApiSessionResponse>('/v1/auth/me')
      return mapApiSession(response)
    } catch (error) {
      if (error instanceof ApiError && error.isUnauthorized) return null
      throw error
    }
  },

  async login(identifier: string, password: string): Promise<SessionPayload> {
    if (IS_DEMO) {
      await demoDelay(450)
      const normalizedIdentifier = identifier.trim().toLowerCase()
      const user = demoDb().users.find((candidate) => candidate.email?.toLowerCase() === normalizedIdentifier || candidate.phone === identifier.trim())
      if (!user || password !== DEMO_PASSWORD) throw new ApiError(422, 'E-mail/téléphone ou mot de passe incorrect.')
      if (user.status !== 'actif') throw new ApiError(403, 'Ce compte est désactivé.')
      window.sessionStorage.setItem(DEMO_SESSION_KEY, user.id)
      return buildDemoSession(user.id)!
    }
    await apiClient.csrf()
    await apiClient.post('/v1/auth/login', { email: identifier, password })
    const response = await apiClient.get<ApiSessionResponse>('/v1/auth/me')
    return mapApiSession(response)
  },

  async logout() {
    if (IS_DEMO) {
      window.sessionStorage.removeItem(DEMO_SESSION_KEY)
      return
    }
    await apiClient.post('/v1/auth/logout')
  },

  async forgotPassword(email: string) {
    if (IS_DEMO) {
      await demoDelay(500)
      return
    }
    await apiClient.csrf()
    await apiClient.post('/v1/auth/forgot-password', { email })
  },

  async resetPassword(input: { token: string; email: string; password: string }) {
    if (IS_DEMO) {
      await demoDelay(500)
      return
    }
    await apiClient.csrf()
    await apiClient.post('/v1/auth/reset-password', { ...input, password_confirmation: input.password })
  },

  async acceptInvitation(input: { phone: string; code: string; password: string }) {
    if (IS_DEMO) {
      throw new Error('L’acceptation d’invitation nécessite une connexion à l’API Laravel.')
    }
    await apiClient.csrf()
    await apiClient.post('/v1/auth/accept-invitation', { ...input, password_confirmation: input.password })
  },

  demoAccounts: () =>
    demoDb().users.map((u) => ({
      email: u.email ?? u.phone ?? '',
      name: u.name,
      role: DEMO_ROLES.find((r) => r.id === u.memberships[0]?.roleId)?.label ?? '',
    })),
  demoPassword: DEMO_PASSWORD,
}
