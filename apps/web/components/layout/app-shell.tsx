'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { useAuth, type Space } from '@/lib/auth/auth-context'
import { FullPageLoader, ForbiddenState } from '@/components/common/states'
import { AppSidebar } from './app-sidebar'
import { Topbar } from './topbar'
import { EstablishmentLogo } from '@/components/common/establishment-logo'

export function AppShell({ space, children }: { space: Space; children: React.ReactNode }) {
  const { status, spaces, activeSchool } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (status === 'unauthenticated') router.replace('/login')
  }, [status, router])

  if (status !== 'authenticated') return <FullPageLoader label="Vérification de la session…" />

  const allowed = spaces.includes(space)

  return (
    <SidebarProvider>
      {allowed && <AppSidebar space={space} />}
      <SidebarInset>
        <Topbar space={space} />
        {space === 'school' && activeSchool && (
          <header className="print-establishment-header" aria-label="En-tête officiel de l’établissement">
            <EstablishmentLogo name={activeSchool.name} logoUrl={activeSchool.logoUrl} className="size-16 rounded-md" />
            <div className="min-w-0 flex-1">
              <h1>{activeSchool.name}</h1>
              {activeSchool.motto && <p>{activeSchool.motto}</p>}
              {(() => {
                const authority = [activeSchool.educationDivision, activeSchool.statutoryTutelle, activeSchool.educationAuthority, activeSchool.network ?? activeSchool.profile?.managementNetwork].filter(Boolean).join(' · ')
                const contacts = [activeSchool.address, activeSchool.phone, activeSchool.phoneSecondary, activeSchool.email].filter(Boolean).join(' · ')
                const identifiers = [activeSchool.approvalNumber ? `Agrément ${activeSchool.approvalNumber}` : null, activeSchool.secopeNumber ? `SECOPE ${activeSchool.secopeNumber}` : null, activeSchool.directorName ? `Chef d’établissement : ${activeSchool.directorName}` : null].filter(Boolean).join(' · ')
                return <>{authority && <p>{authority}</p>}{contacts && <p>{contacts}</p>}{identifiers && <p>{identifiers}</p>}{activeSchool.healthZone && activeSchool.profile?.academicModules?.includes('itm') && <p>Zone de santé : {activeSchool.healthZone}</p>}</>
              })()}
            </div>
            {activeSchool.sealUrl && <img src={activeSchool.sealUrl} alt="Cachet et signature de l’établissement" className="max-h-16 max-w-28 object-contain" />}
          </header>
        )}
        <main className="mx-auto flex w-full min-w-0 max-w-screen-2xl flex-1 flex-col gap-6 p-4 md:p-6">
          {!allowed ? (
            <ForbiddenState message="Votre compte n'a pas accès à cet espace." />
          ) : space === 'school' && !activeSchool ? (
            <ForbiddenState message="Aucun établissement n'est associé à votre compte." />
          ) : (
            children
          )}
        </main>
      </SidebarInset>
    </SidebarProvider>
  )
}

/** Gate a page section on a permission, server checks remain authoritative */
export function RequirePermission({ permission, children }: { permission: string; children: React.ReactNode }) {
  const { can } = useAuth()
  if (!can(permission)) return <ForbiddenState />
  return <>{children}</>
}
