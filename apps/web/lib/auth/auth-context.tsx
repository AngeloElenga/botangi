'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { authService, type SessionPayload } from './auth-service'
import type { Organization, School } from '@/types/domain'

type Status = 'loading' | 'authenticated' | 'unauthenticated'
export type Space = 'platform' | 'organization' | 'school' | 'parent'

interface AuthContextValue {
  status: Status
  session: SessionPayload | null
  activeSchool: School | null
  activeOrganization: Organization | null
  setActiveSchoolId: (id: string) => void
  setActiveOrganizationId: (id: string) => void
  can: (permission: string) => boolean
  refresh: () => Promise<void>
  spaces: Space[]
  defaultHref: string
  login: (identifier: string, password: string) => Promise<SessionPayload>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

const SCHOOL_PREF = 'botangi.pref.school'
const ORG_PREF = 'botangi.pref.organization'

function permissionsFor(session: SessionPayload, schoolId: string | null, orgId: string | null) {
  const perms = new Set<string>()
  for (const m of session.user.memberships) {
    const role = session.roles.find((r) => r.id === m.roleId)
    if (!role) continue
    if (m.scope === 'platform') {
      role.permissions.filter((p) => p.startsWith('platform.')).forEach((p) => perms.add(p))
      continue
    }
    const school = session.schools.find((s) => s.id === schoolId)
    const applies =
      m.scope === 'guardian' ||
      (m.scope === 'organization' && (m.scopeId === orgId || m.scopeId === school?.organizationId)) ||
      (m.scope === 'school' && m.scopeId === schoolId)
    if (applies) role.permissions.forEach((p) => perms.add(p))
  }
  return perms
}

function computeSpaces(session: SessionPayload | null): Space[] {
  if (!session) return []
  const scopes = new Set(session.user.memberships.map((m) => m.scope))
  if (scopes.has('platform')) return ['platform']
  const spaces: Space[] = []
  if (scopes.has('organization')) spaces.push('organization')
  if (session.schools.length > 0) spaces.push('school')
  if (scopes.has('guardian')) spaces.push('parent')
  return spaces
}

const SPACE_HOME: Record<Space, string> = {
  platform: '/platform',
  organization: '/organization',
  school: '/school',
  parent: '/parent',
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>('loading')
  const [session, setSession] = useState<SessionPayload | null>(null)
  const [schoolId, setSchoolId] = useState<string | null>(null)
  const [orgId, setOrgId] = useState<string | null>(null)

  const hydrate = useCallback((payload: SessionPayload | null) => {
    setSession(payload)
    setStatus(payload ? 'authenticated' : 'unauthenticated')
    if (!payload) return
    const prefSchool = window.localStorage.getItem(SCHOOL_PREF)
    const prefOrg = window.localStorage.getItem(ORG_PREF)
    setSchoolId(payload.schools.find((s) => s.id === prefSchool)?.id ?? payload.schools[0]?.id ?? null)
    setOrgId(payload.organizations.find((o) => o.id === prefOrg)?.id ?? payload.organizations[0]?.id ?? null)
  }, [])

  useEffect(() => {
    let cancelled = false
    authService
      .me()
      .then((payload) => !cancelled && hydrate(payload))
      .catch(() => !cancelled && hydrate(null))
    return () => {
      cancelled = true
    }
  }, [hydrate])

  const value = useMemo<AuthContextValue>(() => {
    const perms = session ? permissionsFor(session, schoolId, orgId) : new Set<string>()
    const spaces = computeSpaces(session)
    return {
      status,
      session,
      activeSchool: session?.schools.find((s) => s.id === schoolId) ?? null,
      activeOrganization: session?.organizations.find((o) => o.id === orgId) ?? null,
      setActiveSchoolId: (id) => {
        window.localStorage.setItem(SCHOOL_PREF, id)
        setSchoolId(id)
      },
      setActiveOrganizationId: (id) => {
        window.localStorage.setItem(ORG_PREF, id)
        setOrgId(id)
      },
      can: (permission) => perms.has(permission),
      refresh: async () => {
        const payload = await authService.me()
        hydrate(payload)
      },
      spaces,
      defaultHref: spaces[0] ? SPACE_HOME[spaces[0]] : '/login',
      login: async (identifier, password) => {
        const payload = await authService.login(identifier, password)
        hydrate(payload)
        return payload
      },
      logout: async () => {
        await authService.logout()
        hydrate(null)
      },
    }
  }, [status, session, schoolId, orgId, hydrate])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}

export function spaceHome(space: Space) {
  return SPACE_HOME[space]
}
