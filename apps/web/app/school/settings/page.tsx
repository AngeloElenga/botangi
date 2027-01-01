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
import { EstablishmentLogo } from '@/components/common/establishment-logo'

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
    logoUrl: school.logoUrl,
    motto: school.motto,
    educationAuthority: school.educationAuthority,
    approvalNumber: school.approvalNumber,
    secopeNumber: school.secopeNumber,
    directorName: school.directorName,
    directorUserId: school.directorUserId,
    phone: school.phone,
    phoneSecondary: school.phoneSecondary,
    email: school.email,
    slogan: school.motto,
    statutoryTutelle: school.statutoryTutelle,
    network: school.network,
    educationDivision: school.educationDivision,
    healthZone: school.healthZone,
    sealUrl: school.sealUrl,
    timezone: null,
    matriculePrefix: null,
    profile: school.profile ?? null,
    createdAt: school.createdAt,
  } : null
  const periods = useSWR(schoolId ? ['periods', schoolId] : null, () => pedagogyService.periods(schoolId))
  const courses = useSWR(schoolId ? ['academic-courses', schoolId] : null, () => pedagogyService.academicCourses(schoolId))
  const categories = useSWR(schoolId ? ['expense-categories', schoolId] : null, () => financeService.expenseCategories(schoolId))
  const hasHealthModule = school?.profile?.academicModules?.includes('itm') ?? false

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
          {(() => {
            const info: [string, string | null | undefined][] = [
              ['Nom officiel', school.name], ['Code Botangi', school.code], ['Directeur / chef d’établissement', school.directorName],
              ['Téléphone', school.phone], ['Téléphone secondaire', school.phoneSecondary], ['E-mail', school.email],
              ['Devise / slogan', school.motto], ['Province', school.province],
              ['Ville', school.city], ['Commune', school.commune], ['Quartier', school.quartier], ['Adresse', school.address],
              ['Statut administratif', school.statutoryTutelle ?? school.profile?.administrativeStatus],
              ['Réseau', school.network ?? school.profile?.managementNetwork], ['Autorité de tutelle', school.educationAuthority],
              ['Province éducationnelle / sous-division', school.educationDivision], ...(hasHealthModule ? [['Zone de santé', school.healthZone] as [string, string | null | undefined]] : []),
              ['Agrément', school.approvalNumber], ['SECOPE', school.secopeNumber],
            ]
            const missingCore = !school.phone?.trim() || !school.approvalNumber?.trim()
            return <>
              <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
                {info.filter(([, value]) => Boolean(value?.trim())).map(([label, value]) => <div key={label} className="flex min-w-0 flex-col gap-1"><dt className="text-xs uppercase tracking-wide text-muted-foreground">{label}</dt><dd className="break-words">{value}</dd></div>)}
              </dl>
              {missingCore && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm"><p className="text-muted-foreground">Le téléphone ou l’agrément manque au profil officiel.</p><Button type="button" size="sm" variant="outline" onClick={() => setEditingEstablishment(true)}>Compléter le profil officiel</Button></div>}
            </>
          })()}
          <div className="flex flex-wrap items-center gap-3 border-t pt-4 text-sm text-muted-foreground"><EstablishmentLogo name={school.name} logoUrl={school.logoUrl} />{school.sealUrl && <img src={school.sealUrl} alt="Cachet officiel" className="max-h-12 max-w-24 object-contain" />}<span>Aperçu de l’identité utilisée dans l’application et sur les impressions.</span></div>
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
