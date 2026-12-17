'use client'

import { useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { useAuth, type Space } from '@/lib/auth/auth-context'
import { FullPageLoader, ForbiddenState } from '@/components/common/states'
import { AppSidebar } from './app-sidebar'
import { Topbar } from './topbar'

export function AppShell({ space, children }: { space: Space; children: React.ReactNode }) {
  const { status, spaces, activeSchool } = useAuth()
  const router = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    if (status === 'unauthenticated') router.replace(`/login?next=${encodeURIComponent(pathname)}`)
  }, [status, router, pathname])

  if (status !== 'authenticated') return <FullPageLoader label="Vérification de la session…" />

  const allowed = spaces.includes(space)

  return (
    <SidebarProvider>
      {allowed && <AppSidebar space={space} />}
      <SidebarInset>
        <Topbar space={space} />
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
