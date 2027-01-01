import {
  Activity,
  BarChart3,
  BookOpenCheck,
  Building2,
  ClipboardCheck,
  CreditCard,
  FileClock,
  GraduationCap,
  Landmark,
  LayoutDashboard,
  Megaphone,
  Receipt,
  School,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  UserCog,
  Users,
  UsersRound,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import type { Space } from '@/lib/auth/auth-context'

export interface NavItem {
  title: string
  href: string
  icon: LucideIcon
  permission?: string
}

export interface NavGroup {
  label: string
  items: NavItem[]
}

export const NAV: Record<Space, NavGroup[]> = {
  platform: [
    {
      label: 'Plateforme',
      items: [
        { title: 'Tableau de bord', href: '/platform', icon: LayoutDashboard, permission: 'platform.dashboard' },
        { title: 'Organisations', href: '/platform/organizations', icon: Building2, permission: 'platform.organizations.manage' },
        { title: 'Établissements', href: '/platform/schools', icon: School, permission: 'platform.organizations.manage' },
      ],
    },
    {
      label: 'Commercial',
      items: [
        { title: 'Plans et abonnements', href: '/platform/subscriptions', icon: CreditCard, permission: 'platform.subscriptions.manage' },
        { title: 'Facturation', href: '/platform/billing', icon: Receipt, permission: 'platform.subscriptions.manage' },
      ],
    },
    {
      label: 'Sécurité',
      items: [
        { title: 'Rôles et permissions', href: '/platform/roles', icon: ShieldCheck, permission: 'platform.users.manage' },
        { title: "Journal d'audit", href: '/platform/audit', icon: FileClock, permission: 'platform.audit.view' },
      ],
    },
  ],
  organization: [
    {
      label: 'Organisation',
      items: [
        { title: 'Tableau consolidé', href: '/organization', icon: LayoutDashboard, permission: 'org.dashboard' },
        { title: 'Établissements', href: '/organization/schools', icon: School, permission: 'org.schools.view' },
        { title: 'Responsables et utilisateurs', href: '/organization/users', icon: UserCog, permission: 'org.users.manage' },
      ],
    },
    {
      label: 'BOTANGI',
      items: [{ title: 'Factures et paiements', href: '/organization/billing', icon: Receipt, permission: 'org.billing.view' }],
    },
  ],
  school: [
    {
      label: 'Pilotage',
      items: [{ title: 'Tableau de bord', href: '/school', icon: LayoutDashboard, permission: 'school.dashboard' }],
    },
    {
      label: 'Scolarité',
      items: [
        { title: 'Élèves', href: '/school/students', icon: GraduationCap, permission: 'students.view' },
        { title: 'Parents', href: '/school/guardians', icon: UsersRound, permission: 'guardians.view' },
        { title: 'Classes et inscriptions', href: '/school/classes', icon: BookOpenCheck, permission: 'students.view' },
      ],
    },
    {
      label: 'Vie scolaire',
      items: [
        { title: 'Présences et absences', href: '/school/attendance', icon: ClipboardCheck, permission: 'attendance.view' },
        { title: 'Personnel', href: '/school/staff', icon: Users, permission: 'staff.view' },
        { title: 'Enseignants', href: '/school/teachers', icon: Activity, permission: 'staff.view' },
        { title: 'Pédagogie', href: '/school/pedagogy', icon: BookOpenCheck, permission: 'pedagogy.view' },
      ],
    },
    {
      label: 'Finances',
      items: [
        { title: 'Recettes scolaires', href: '/school/finance', icon: Wallet, permission: 'finance.view' },
        { title: 'Dépenses', href: '/school/expenses', icon: Receipt, permission: 'expenses.view' },
        { title: 'Caisse', href: '/school/cash', icon: Landmark, permission: 'cash.view' },
      ],
    },
    {
      label: 'Établissement',
      items: [
        { title: 'Communication', href: '/school/communication', icon: Megaphone, permission: 'school.dashboard' },
        { title: 'Rapports', href: '/school/reports', icon: BarChart3, permission: 'reports.view' },
        { title: 'Administration', href: '/school/administration', icon: Settings2, permission: 'settings.manage' },
        { title: 'Paramètres', href: '/school/settings', icon: SlidersHorizontal, permission: 'settings.manage' },
      ],
    },
  ],
  parent: [
    {
      label: 'Espace parent',
      items: [
        { title: 'Mes enfants', href: '/parent', icon: UsersRound, permission: 'parent.portal' },
        { title: 'Dérogations', href: '/parent/derogations', icon: FileClock, permission: 'parent.portal' },
        { title: 'Communiqués', href: '/parent/announcements', icon: Megaphone, permission: 'parent.portal' },
      ],
    },
  ],
}

export const SPACE_LABELS: Record<Space, string> = {
  platform: 'Administration BOTANGI',
  organization: 'Espace organisation',
  school: 'Espace établissement',
  parent: 'Espace parent',
}

export function findNavTitle(space: Space, pathname: string) {
  const items = NAV[space].flatMap((g) => g.items)
  const exact = items.find((i) => i.href === pathname)
  if (exact) return exact
  return items.filter((i) => pathname.startsWith(`${i.href}/`)).sort((a, b) => b.href.length - a.href.length)[0]
}
