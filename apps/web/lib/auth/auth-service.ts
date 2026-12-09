import { apiClient, ApiError } from '@/lib/api/client'
import { IS_DEMO } from '@/lib/config/env'
import { demoDb, demoDelay } from '@/lib/demo/db'
import { DEMO_ROLES } from '@/lib/demo/roles'
import type { Organization, Role, School, User } from '@/types/domain'

export interface SessionPayload {
  user: User
  roles: Role[]
  organizations: Organization[]
  schools: School[]
  guardianId: string | null
}

const DEMO_PASSWORD = 'botangi2026'
const DEMO_SESSION_KEY = 'botangi.demo.session'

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

/**
 * ENDPOINT HYPOTHESES (Laravel Sanctum SPA — to be confirmed):
 *   GET  /sanctum/csrf-cookie
 *   POST /api/auth/login           { email, password }
 *   POST /api/auth/logout
 *   GET  /api/auth/me              -> SessionPayload
 *   POST /api/auth/forgot-password { email }
 *   POST /api/auth/reset-password  { token, email, password, password_confirmation }
 */
export const authService = {
  async me(): Promise<SessionPayload | null> {
    if (IS_DEMO) {
      if (typeof window === 'undefined') return null
      const id = window.sessionStorage.getItem(DEMO_SESSION_KEY)
      return id ? buildDemoSession(id) : null
    }
    try {
      return await apiClient.get<SessionPayload>('/auth/me')
    } catch (error) {
      if (error instanceof ApiError && error.isUnauthorized) return null
      throw error
    }
  },

  async login(email: string, password: string): Promise<SessionPayload> {
    if (IS_DEMO) {
      await demoDelay(450)
      const user = demoDb().users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase())
      if (!user || password !== DEMO_PASSWORD) throw new ApiError(422, 'Adresse e-mail ou mot de passe incorrect.')
      if (user.status !== 'actif') throw new ApiError(403, 'Ce compte est désactivé.')
      window.sessionStorage.setItem(DEMO_SESSION_KEY, user.id)
      return buildDemoSession(user.id)!
    }
    await apiClient.csrf()
    await apiClient.post('/auth/login', { email, password })
    const session = await apiClient.get<SessionPayload>('/auth/me')
    return session
  },

  async logout() {
    if (IS_DEMO) {
      window.sessionStorage.removeItem(DEMO_SESSION_KEY)
      return
    }
    await apiClient.post('/auth/logout')
  },

  async forgotPassword(email: string) {
    if (IS_DEMO) {
      await demoDelay(500)
      return
    }
    await apiClient.csrf()
    await apiClient.post('/auth/forgot-password', { email })
  },

  async resetPassword(input: { token: string; email: string; password: string }) {
    if (IS_DEMO) {
      await demoDelay(500)
      return
    }
    await apiClient.csrf()
    await apiClient.post('/auth/reset-password', { ...input, password_confirmation: input.password })
  },

  demoAccounts: () =>
    demoDb().users.map((u) => ({
      email: u.email,
      name: u.name,
      role: DEMO_ROLES.find((r) => r.id === u.memberships[0]?.roleId)?.label ?? '',
    })),
  demoPassword: DEMO_PASSWORD,
}
