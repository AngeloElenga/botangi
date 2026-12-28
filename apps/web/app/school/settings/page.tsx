'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { Layers3, Pencil } from 'lucide-react'
import { PageHeader, Section } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { Status } from '@/components/common/status-badge'
import { Button } from '@/components/ui/button'
import { AcademicSetupDialog } from '@/components/tenancy/academic-setup-dialog'
import { EstablishmentProfileDialog } from '@/components/tenancy/establishment-profile-dialog'
import { AcademicPeriodDialog } from '@/components/tenancy/academic-period-dialog'
import { CourseCatalogDialog } from '@/features/pedagogy/course-catalog-dialog'
import { pedagogyService } from '@/features/pedagogy/service'
import { financeService } from '@/features/finance/service'
import type { EstablishmentSummary } from '@/features/tenancy/service'
import { useSchool } from '@/lib/hooks/use-school'
import { formatMoney } from '@/lib/utils/format'
import { EditEstablishmentDialog } from '@/components/tenancy/edit-establishment-dialog'
import { useAuth } from '@/lib/auth/auth-context'

export default function SettingsPage() {
  const { schoolId, school } = useSchool()
  const { refresh } = useAuth()
  const [configuringAcademic, setConfiguringAcademic] = useState(false)
  const [configuringProfile, setConfiguringProfile] = useState(false)
  const [configuringCourses, setConfiguringCourses] = useState(false)
  const [editingEstablishment, setEditingEstablishment] = useState(false)
  const [configuringPeriods, setConfiguringPeriods] = useState(false)
  const establishment: EstablishmentSummary | null = school ? {
    id: school.id,
    code: school.code,
    organizationId: school.organizationId,
    organizationName: '',
    name: school.name,
    timezone: null,
    matriculePrefix: null,
    profile: school.profile ?? null,
    createdAt: school.createdAt,
  } : null
  const periods = useSWR(schoolId ? ['periods', schoolId] : null, () => pedagogyService.periods(schoolId))
  const courses = useSWR(schoolId ? ['academic-courses', schoolId] : null, () => pedagogyService.academicCourses(schoolId))
  const categories = useSWR(schoolId ? ['expense-categories', schoolId] : null, () => financeService.expenseCategories(schoolId))

  return (
    <RequirePermission permission="settings.manage">
      <PageHeader
        title="Paramètres"
        description="Configuration de l'établissement, de l'année scolaire et des référentiels."
        actions={establishment && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setConfiguringProfile(true)}>Profil de l’établissement</Button>
            <Button variant="outline" onClick={() => setEditingEstablishment(true)}><Pencil />Modifier les informations</Button>
            <Button variant="outline" onClick={() => setConfiguringAcademic(true)}><Layers3 />Années et structure pédagogique</Button>
          </div>
        )}
      />
      {configuringProfile && establishment && (
        <EstablishmentProfileDialog
          key={`profile-${establishment.id}`}
          establishment={establishment}
          open={configuringProfile}
          onOpenChange={setConfiguringProfile}
        />
      )}
      {school && (
        <EditEstablishmentDialog
          key={`details-${school.id}`}
          establishment={school}
          mode="establishment"
          open={editingEstablishment}
          onOpenChange={setEditingEstablishment}
          onSaved={refresh}
        />
      )}
      {configuringAcademic && establishment && (
        <AcademicSetupDialog
          establishment={establishment}
          onOpenChange={setConfiguringAcademic}
        />
      )}
      {configuringPeriods && school && <AcademicPeriodDialog establishmentId={school.id} onOpenChange={setConfiguringPeriods} />}
      {configuringCourses && establishment && <CourseCatalogDialog establishmentId={establishment.id} onOpenChange={setConfiguringCourses} />}
      {school && (
        <Section title="Établissement">
          <dl className="grid gap-4 text-sm sm:grid-cols-3">
            {[
              ['Nom', school.name], ['Code', school.code], ['Directeur', school.directorName],
              ['Province', school.province || '—'],
              ['Ville / commune', [school.city, school.commune].filter(Boolean).join(' · ') || '—'],
              ['Quartier', school.quartier || '—'], ['Adresse', school.address || '—'], ['Téléphone', school.phone],
            ].map(([k, v]) => <div key={k} className="flex flex-col gap-1"><dt className="text-xs uppercase tracking-wide text-muted-foreground">{k}</dt><dd>{v}</dd></div>)}
          </dl>
        </Section>
      )}
      <div className="grid gap-6 lg:grid-cols-3">
        <Section title="Périodes" actions={<Button type="button" size="sm" variant="outline" onClick={() => setConfiguringPeriods(true)}>Configurer</Button>}>
          <ul className="flex flex-col divide-y text-sm">{periods.data?.map((p) => <li key={p.id} className="flex items-center justify-between py-2">{p.label}<Status value={p.status} /></li>)}</ul>
        </Section>
        <Section
          title="Cours"
          description="Cours rattachés aux niveaux de l’année scolaire active."
          actions={<Button type="button" size="sm" variant="outline" onClick={() => setConfiguringCourses(true)}>Configurer</Button>}
        >
          {courses.error ? (
            <div className="flex flex-col gap-2 text-sm text-destructive">
              <p>Impossible de charger les cours configurés.</p>
              <Button type="button" size="sm" variant="outline" className="self-start" onClick={() => void courses.mutate()}>Réessayer</Button>
            </div>
          ) : courses.isLoading ? (
            <p className="text-sm text-muted-foreground">Chargement des cours…</p>
          ) : (courses.data?.filter((course) => course.isActive !== false).length ?? 0) === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun cours configuré pour l’année active.</p>
          ) : (
            <ul className="flex flex-col divide-y text-sm">
              {courses.data?.filter((course) => course.isActive !== false).map((course) => (
                <li key={course.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>{course.name}{course.activityType ? <span className="ml-1 text-xs text-muted-foreground">· {course.activityType}</span> : null}</span>
                  <span className="font-mono text-xs text-muted-foreground">{course.code}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section title="Budgets de dépenses">
          <ul className="flex flex-col divide-y text-sm">{categories.data?.map((c) => <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span>{c.label}</span><span className="font-mono text-xs">USD {formatMoney(c.monthlyBudgetUsd, 'USD')} · CDF {formatMoney(c.monthlyBudgetCdf, 'CDF')}</span></li>)}</ul>
        </Section>
      </div>
    </RequirePermission>
  )
}
