import { apiClient } from '@/lib/api/client'
import { run } from '@/lib/api/run'
import { demoDb, demoId, nowIso } from '@/lib/demo/db'
import { schoolMetrics, type SchoolMetrics } from '@/lib/demo/metrics'
import { DEMO_ROLES } from '@/lib/demo/roles'
import type { AuditLog, Organization, Plan, PlatformInvoice, PlatformPayment, Role, School, Subscription, User } from '@/types/domain'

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

  roles: () => run(() => apiClient.get<Role[]>('/roles'), () => DEMO_ROLES),

  users: (organizationId?: string) =>
    run(
      () => apiClient.get<(User & { contextLabel: string; roleLabel: string })[]>('/users', { query: { organization_id: organizationId } }),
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
