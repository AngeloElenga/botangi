'use client'

import { useEffect, useRef } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import useSWR from 'swr'
import { ArrowLeft, Megaphone } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/common/states'
import { PageHeader } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { parentService } from '@/features/parent/service'
import { useAuth } from '@/lib/auth/auth-context'
import { formatDateTime } from '@/lib/utils/format'
import { EstablishmentLogo } from '@/components/common/establishment-logo'

export default function ParentAnnouncementDetailPage() {
  const params = useParams<{ id: string }>()
  const announcementId = params.id
  const { session } = useAuth()
  const guardianId = session?.guardianId ?? ''
  const markedId = useRef<string | null>(null)
  const { data, error, mutate } = useSWR(
    guardianId ? ['parent-announcements', guardianId] : null,
    () => parentService.announcements(guardianId),
  )
  const announcement = data?.items.find((item) => item.id === announcementId)

  useEffect(() => {
    if (!announcement || announcement.isRead || markedId.current === announcement.id) return
    markedId.current = announcement.id
    void parentService.markAnnouncementRead(announcement.id).then(() => mutate())
  }, [announcement, mutate])

  return (
    <RequirePermission permission="parent.portal">
      <PageHeader title={announcement?.title ?? 'Communiqué'} description={announcement?.schoolName ?? 'Message de votre établissement'} actions={<Button variant="outline" nativeButton={false} render={<Link href="/parent/announcements" />}><ArrowLeft />Retour aux communiqués</Button>} />
      {error ? <ErrorState error={error} onRetry={mutate} /> : !data ? <LoadingBlock rows={3} /> : !announcement ? (
        <EmptyState icon={Megaphone} title="Communiqué introuvable" description="Ce message n’est pas destiné à un enfant associé à votre compte." />
      ) : (
        <article className="max-w-3xl rounded-xl border bg-card p-5 sm:p-8">
          <div className="mb-5 flex items-center gap-3 border-b pb-4"><EstablishmentLogo name={announcement.schoolName ?? 'Établissement'} logoUrl={announcement.schoolLogoUrl} /><span className="font-medium">{announcement.schoolName}</span></div>
          <div className="mb-5 border-b pb-4 text-sm text-muted-foreground">Publié par {announcement.author} · {formatDateTime(announcement.publishedAt)}</div>
          <div className="whitespace-pre-wrap text-base leading-7 text-card-foreground">{announcement.body}</div>
        </article>
      )}
    </RequirePermission>
  )
}
