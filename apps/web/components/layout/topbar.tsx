'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTheme } from 'next-themes'
import useSWR from 'swr'
import { Bell, Moon, Sun } from 'lucide-react'
import { SidebarTrigger } from '@/components/ui/sidebar'
import { Separator } from '@/components/ui/separator'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Breadcrumb, BreadcrumbItem, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb'
import type { Space } from '@/lib/auth/auth-context'
import { findNavTitle, SPACE_LABELS } from './nav-config'
import { IS_DEMO } from '@/lib/config/env'
import { communicationService } from '@/features/communication/service'
import { formatDateTime } from '@/lib/utils/format'
import { GlobalSearch } from './global-search'
import { cn } from '@/lib/utils'

function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme()
  return (
    <Button variant="ghost" size="icon-sm" aria-label="Changer de thème" onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}>
      <Sun className="hidden dark:block" />
      <Moon className="dark:hidden" />
    </Button>
  )
}

function Notifications() {
  const { data, mutate } = useSWR(IS_DEMO ? ['notifications'] : null, () => communicationService.notifications())

  // Laravel does not expose the notifications endpoints yet. Keep the demo
  // experience available without generating repeated 404s in API mode.
  if (!IS_DEMO) return null

  const unread = data?.filter((n) => !n.read).length ?? 0
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button variant="ghost" size="icon-sm" aria-label={`Notifications${unread ? `, ${unread} non lues` : ''}`} className="relative">
            <Bell />
            {unread > 0 && <span className="absolute top-1 right-1 size-2 rounded-full bg-destructive" aria-hidden />}
          </Button>
        }
      />
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b px-3 py-2">
          <p className="text-sm font-medium">Notifications</p>
          {unread > 0 && (
            <Button
              variant="link"
              size="xs"
              onClick={async () => {
                await communicationService.markAllRead()
                mutate()
              }}
            >
              Tout marquer comme lu
            </Button>
          )}
        </div>
        <ul className="max-h-80 overflow-y-auto">
          {(data ?? []).map((n) => (
            <li key={n.id} className="border-b last:border-0">
              <Link href={n.href ?? '#'} className={cn('flex flex-col gap-0.5 px-3 py-2.5 hover:bg-muted', !n.read && 'bg-primary/5')}>
                <span className="text-sm font-medium">{n.title}</span>
                <span className="text-xs leading-relaxed text-muted-foreground">{n.body}</span>
                <span className="text-xs text-muted-foreground">{formatDateTime(n.createdAt)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  )
}

export function Topbar({ space }: { space: Space }) {
  const pathname = usePathname()
  const item = findNavTitle(space, pathname)
  const isDetail = item && pathname !== item.href

  return (
    <header data-print-hide className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b bg-background/90 px-3 backdrop-blur md:px-4">
      <SidebarTrigger />
      <Separator orientation="vertical" className="h-5" />
      <Breadcrumb className="hidden min-w-0 md:block">
        <BreadcrumbList>
          <BreadcrumbItem>{SPACE_LABELS[space]}</BreadcrumbItem>
          {item && (
            <>
              <BreadcrumbSeparator />
              <BreadcrumbItem>{isDetail ? <Link href={item.href} className="hover:text-foreground">{item.title}</Link> : <BreadcrumbPage>{item.title}</BreadcrumbPage>}</BreadcrumbItem>
            </>
          )}
          {isDetail && (
            <>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>{pathname.endsWith('/new') ? 'Nouveau' : 'Détail'}</BreadcrumbPage>
              </BreadcrumbItem>
            </>
          )}
        </BreadcrumbList>
      </Breadcrumb>
      <div className="ml-auto flex items-center gap-1">
        {IS_DEMO && (
          <span className="mr-1 hidden rounded-md border border-warning/40 bg-warning/15 px-2 py-0.5 text-xs font-medium text-warning-foreground sm:inline dark:text-warning">
            Données de démonstration
          </span>
        )}
        {space === 'school' && <GlobalSearch />}
        <Notifications />
        <ThemeToggle />
      </div>
    </header>
  )
}
