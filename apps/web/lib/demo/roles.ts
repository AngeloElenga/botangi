import type { Role } from '@/types/domain'

/**
 * DEMO role catalog. In production, roles and permissions are configured and
 * returned by the Laravel API. Components never check role ids, only
 * permission strings via `useAuth().can(...)`.
 */
export const PERMISSIONS = {
  platform: ['platform.dashboard', 'platform.organizations.manage', 'platform.subscriptions.manage', 'platform.audit.view', 'platform.users.manage'],
  organization: ['org.dashboard', 'org.schools.view', 'org.schools.manage', 'org.users.manage', 'org.billing.view', 'org.billing.pay', 'org.reports.view'],
  school: [
    'school.dashboard',
    'students.view',
    'students.manage',
    'guardians.view',
    'guardians.manage',
    'classes.manage',
    'attendance.view',
    'attendance.record',
    'attendance.validate',
    'staff.view',
    'staff.manage',
    'pedagogy.view',
    'grades.enter',
    'grades.validate',
    'finance.view',
    'finance.collect',
    'finance.cancel',
    'expenses.view',
    'expenses.create',
    'expenses.approve',
    'expenses.pay',
    'cash.view',
    'cash.operate',
    'communication.send',
    'reports.view',
    'settings.manage',
  ],
  guardian: ['parent.portal'],
} as const

const ALL_SCHOOL = [...PERMISSIONS.school]

export const DEMO_ROLES: Role[] = [
  { id: 'super_admin', label: 'Super administrateur BOTANGI', scope: 'platform', description: 'Administre la plateforme, les organisations clientes et les abonnements.', permissions: [...PERMISSIONS.platform] },
  { id: 'org_owner', label: "Propriétaire d'organisation", scope: 'organization', description: 'Consulte et pilote tous les établissements de son organisation.', permissions: [...PERMISSIONS.organization, ...ALL_SCHOOL] },
  { id: 'org_admin', label: "Administrateur d'organisation", scope: 'organization', description: "Gère les utilisateurs et établissements de l'organisation.", permissions: ['org.dashboard', 'org.schools.view', 'org.users.manage', 'org.reports.view', 'school.dashboard', 'students.view', 'reports.view'] },
  { id: 'director', label: "Directeur d'établissement", scope: 'school', description: "Pilote l'établissement. Limité à son établissement sauf délégation.", permissions: ALL_SCHOOL },
  { id: 'prefect', label: 'Préfet', scope: 'school', description: 'Direction des humanités.', permissions: ALL_SCHOOL.filter((p) => !p.startsWith('settings')) },
  { id: 'studies_director', label: 'Directeur des études', scope: 'school', description: 'Pédagogie, notes et bulletins.', permissions: ['school.dashboard', 'students.view', 'guardians.view', 'attendance.view', 'attendance.validate', 'staff.view', 'pedagogy.view', 'grades.enter', 'grades.validate', 'communication.send', 'reports.view'] },
  { id: 'secretary', label: 'Secrétaire', scope: 'school', description: 'Inscriptions, dossiers élèves et personnel.', permissions: ['school.dashboard', 'students.view', 'students.manage', 'guardians.view', 'guardians.manage', 'attendance.view', 'attendance.record', 'staff.view', 'communication.send'] },
  { id: 'accountant', label: 'Comptable', scope: 'school', description: 'Recettes, dépenses et caisse.', permissions: ['school.dashboard', 'students.view', 'guardians.view', 'finance.view', 'finance.collect', 'expenses.view', 'expenses.create', 'expenses.pay', 'cash.view', 'cash.operate', 'reports.view'] },
  { id: 'teacher', label: 'Enseignant', scope: 'school', description: 'Appel de ses classes et saisie des notes.', permissions: ['school.dashboard', 'students.view', 'attendance.view', 'attendance.record', 'pedagogy.view', 'grades.enter'] },
  { id: 'supervisor', label: 'Surveillant', scope: 'school', description: 'Présences et discipline.', permissions: ['school.dashboard', 'students.view', 'attendance.view', 'attendance.record', 'staff.view'] },
  { id: 'guardian', label: 'Parent / tuteur', scope: 'guardian', description: 'Compte global : accès aux seuls enfants associés.', permissions: [...PERMISSIONS.guardian] },
]

export const PERMISSION_LABELS: Record<string, string> = {
  'school.dashboard': 'Tableau de bord',
  'students.view': 'Consulter les élèves',
  'students.manage': 'Gérer les élèves et inscriptions',
  'guardians.view': 'Consulter les parents',
  'guardians.manage': 'Gérer les parents',
  'classes.manage': 'Gérer les classes',
  'attendance.view': 'Consulter les présences',
  'attendance.record': 'Enregistrer les présences',
  'attendance.validate': 'Valider les justifications',
  'staff.view': 'Consulter le personnel',
  'staff.manage': 'Gérer le personnel',
  'pedagogy.view': 'Consulter la pédagogie',
  'grades.enter': 'Saisir les notes',
  'grades.validate': 'Valider les notes',
  'finance.view': 'Consulter les recettes',
  'finance.collect': 'Encaisser les paiements',
  'finance.cancel': 'Annuler un paiement',
  'expenses.view': 'Consulter les dépenses',
  'expenses.create': 'Créer des dépenses',
  'expenses.approve': 'Approuver les dépenses',
  'expenses.pay': 'Payer les dépenses',
  'cash.view': 'Consulter la caisse',
  'cash.operate': 'Ouvrir / fermer la caisse',
  'communication.send': 'Publier des annonces',
  'reports.view': 'Consulter les rapports',
  'settings.manage': 'Paramètres de l’établissement',
}
