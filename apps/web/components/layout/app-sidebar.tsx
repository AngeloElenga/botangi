'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import useSWR from 'swr'
import { Check, ChevronsUpDown, LogOut } from 'lucide-react'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from '@/components/ui/sidebar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { useAuth, spaceHome, type Space } from '@/lib/auth/auth-context'
import { NAV, SPACE_LABELS } from './nav-config'
import { initials } from '@/lib/utils/format'
import { BrandMark } from './brand'
import { parentService } from '@/features/parent/service'
import { EstablishmentLogo } from '@/components/common/establishment-logo'

function ContextSwitcher({ space }: { space: Space }) {
  const { session, activeSchool, activeOrganization, setActiveSchoolId, setActiveOrganizationId } = useAuth()
  if (!session) return null

  if (space === 'school') {
    const orgName = session.organizations.find((o) => o.id === activeSchool?.organizationId)?.name
    return (
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <SidebarMenuButton size="lg" className="data-popup-open:bg-sidebar-accent">
              <EstablishmentLogo name={activeSchool?.name ?? 'Établissement'} logoUrl={activeSchool?.logoUrl} className="size-8 rounded-lg" />
              <span className="flex min-w-0 flex-1 flex-col text-left leading-tight">
                <span className="truncate text-sm font-medium">{activeSchool?.shortName}</span>
                <span className="truncate text-xs text-sidebar-foreground/60">{orgName ?? 'Établissement'}</span>
              </span>
              <ChevronsUpDown className="ml-auto size-4 opacity-60" />
            </SidebarMenuButton>
          }
        />
        <DropdownMenuContent className="w-64" align="start">
          <DropdownMenuGroup>
            <DropdownMenuLabel>Changer d&apos;établissement</DropdownMenuLabel>
            {session.schools.map((s) => (
              <DropdownMenuItem key={s.id} onClick={() => setActiveSchoolId(s.id)}>
                <EstablishmentLogo name={s.name} logoUrl={s.logoUrl} className="size-8 rounded-md" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate">{s.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {s.commune}, {s.city}
                  </span>
                </span>
                {s.id === activeSchool?.id && <Check className="size-4" />}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    )
  }

  if (space === 'organization' && session.organizations.length > 0) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <SidebarMenuButton size="lg">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-sidebar-primary text-xs font-semibold text-sidebar-primary-foreground">
                {initials(activeOrganization?.name ?? '')}
              </span>
              <span className="flex min-w-0 flex-1 flex-col text-left leading-tight">
                <span className="truncate text-sm font-medium">{activeOrganization?.name}</span>
                <span className="truncate text-xs text-sidebar-foreground/60">{activeOrganization?.kind === 'groupe' ? 'Groupe scolaire' : activeOrganization?.kind === 'independant' ? 'École indépendante' : 'Organisation'}</span>
              </span>
              <ChevronsUpDown className="ml-auto size-4 opacity-60" />
            </SidebarMenuButton>
          }
        />
        <DropdownMenuContent className="w-64" align="start">
          <DropdownMenuGroup>
            <DropdownMenuLabel>Organisations</DropdownMenuLabel>
            {session.organizations.map((o) => (
              <DropdownMenuItem key={o.id} onClick={() => setActiveOrganizationId(o.id)}>
                <span className="flex-1 truncate">{o.name}</span>
                {o.id === activeOrganization?.id && <Check className="size-4" />}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    )
  }

  return null
}

export function AppSidebar({ space }: { space: Space }) {
  const pathname = usePathname()
  const router = useRouter()
  const { can, session, spaces, logout } = useAuth()
  const guardianId = session?.guardianId ?? ''
  const { data: parentAnnouncements } = useSWR(
    space === 'parent' && guardianId ? ['parent-announcements', guardianId] : null,
    () => parentService.announcements(guardianId),
  )

  const groups = NAV[space]
    .map((g) => ({ ...g, items: g.items.filter((i) => !i.permission || can(i.permission)) }))
    .filter((g) => g.items.length > 0)

  const isActive = (href: string) => (href === `/${space === 'parent' ? 'parent' : space}` ? pathname === href : pathname === href || pathname.startsWith(`${href}/`))

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" render={<Link href={spaceHome(space)} />}>
              <BrandMark />
              <span className="flex flex-col leading-tight">
                <span className="text-sm font-semibold tracking-wide">BOTANGI</span>
                <span className="text-xs text-sidebar-foreground/60">{SPACE_LABELS[space]}</span>
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          {(space === 'school' || space === 'organization') && (
            <SidebarMenuItem>
              <ContextSwitcher space={space} />
            </SidebarMenuItem>
          )}
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        {groups.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton isActive={isActive(item.href)} tooltip={item.title} render={<Link href={item.href} />}>
                      <item.icon />
                      <span>{item.title}</span>
                      {space === 'parent' && item.href === '/parent/announcements' && (parentAnnouncements?.unreadCount ?? 0) > 0 && (
                        <span className="ml-auto inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground">
                          {parentAnnouncements?.unreadCount}
                        </span>
                      )}
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <SidebarMenuButton size="lg">
                    <Avatar className="size-8 rounded-lg">
                      <AvatarFallback className="rounded-lg bg-sidebar-accent text-xs">{initials(session?.user.name ?? '')}</AvatarFallback>
                    </Avatar>
                    <span className="flex min-w-0 flex-1 flex-col text-left leading-tight">
                      <span className="truncate text-sm font-medium">{session?.user.name}</span>
                      <span className="truncate text-xs text-sidebar-foreground/60">{session?.roles[0]?.label}</span>
                    </span>
                    <ChevronsUpDown className="ml-auto size-4 opacity-60" />
                  </SidebarMenuButton>
                }
              />
              <DropdownMenuContent side="top" align="start" className="w-60">
                {spaces.length > 1 && (
                  <>
                    <DropdownMenuGroup>
                      <DropdownMenuLabel>Changer d&apos;espace</DropdownMenuLabel>
                      {spaces.map((s) => (
                        <DropdownMenuItem key={s} onClick={() => router.push(spaceHome(s))}>
                          <span className="flex-1">{SPACE_LABELS[s]}</span>
                          {s === space && <Check className="size-4" />}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuGroup>
                    <DropdownMenuSeparator />
                  </>
                )}
                <DropdownMenuItem
                  variant="destructive"
                  onClick={async () => {
                    await logout()
                    router.replace('/login')
                  }}
                >
                  <LogOut />
                  Se déconnecter
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
