'use client'

import Link from 'next/link'
import useSWR from 'swr'
import { Megaphone } from 'lucide-react'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/common/states'
import { PageHeader, Section } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { parentService } from '@/features/parent/service'
import { useAuth } from '@/lib/auth/auth-context'
import { formatDateTime } from '@/lib/utils/format'
import { EstablishmentLogo } from '@/components/common/establishment-logo'

export default function ParentAnnouncementsPage() {
  const { session } = useAuth()
  const guardianId = session?.guardianId ?? ''
  const { data, error, mutate } = useSWR(
    guardianId ? ['parent-announcements', guardianId] : null,
    () => parentService.announcements(guardianId),
  )

  return (
    <RequirePermission permission="parent.portal">
      <PageHeader title="Communiqués" description="Les messages publiés par les écoles où vos enfants sont inscrits cette année." />
      <Section title="Messages des établissements">
        {error ? <ErrorState error={error} onRetry={mutate} /> : !data ? <LoadingBlock rows={4} /> : data.items.length === 0 ? (
          <EmptyState icon={Megaphone} title="Aucun communiqué" description="Les nouveaux messages apparaîtront ici dès leur publication." />
        ) : (
          <ul className="divide-y">
            {data.items.map((announcement) => (
              <li key={announcement.id}>
                <Link href={`/parent/announcements/${announcement.id}`} className="flex flex-col gap-2 py-4 transition-colors hover:text-primary sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <EstablishmentLogo name={announcement.schoolName ?? 'Établissement'} logoUrl={announcement.schoolLogoUrl} className="size-9" />
                    <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-semibold">{announcement.title}</h2>
                      {!announcement.isRead && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">Non lu</span>}
                    </div>
                    <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{announcement.body}</p>
                    </div>
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground">{announcement.schoolName} · {formatDateTime(announcement.publishedAt)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </RequirePermission>
  )
}
