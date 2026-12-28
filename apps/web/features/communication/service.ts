import { apiClient } from '@/lib/api/client'
import { run } from '@/lib/api/run'
import { demoDb, demoId, nowIso } from '@/lib/demo/db'
import type { Announcement, AppNotification } from '@/types/domain'

interface ApiAnnouncement {
  id: string
  school_id: string
  school_name?: string
  title: string
  body: string
  audience: Announcement['audience']
  channels: Announcement['channels']
  published_at: string
  author: string
}

const mapAnnouncement = (announcement: ApiAnnouncement): Announcement => ({
  id: announcement.id,
  schoolId: announcement.school_id,
  schoolName: announcement.school_name,
  title: announcement.title,
  body: announcement.body,
  audience: announcement.audience,
  channels: announcement.channels,
  publishedAt: announcement.published_at,
  author: announcement.author,
})

export const communicationService = {
  announcements: (schoolId: string) =>
    run(
      async () => {
        const response = await apiClient.get<{ data: ApiAnnouncement[] }>(`/v1/establishments/${encodeURIComponent(schoolId)}/announcements`)
        return response.data.map(mapAnnouncement)
      },
      () => demoDb().announcements.filter((a) => a.schoolId === schoolId).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)),
    ),

  publish: (schoolId: string, input: Pick<Announcement, 'title' | 'body' | 'audience' | 'channels'>, author: string) =>
    run(
      async () => {
        const response = await apiClient.post<{ data: ApiAnnouncement }>(`/v1/establishments/${encodeURIComponent(schoolId)}/announcements`, input)
        return mapAnnouncement(response.data)
      },
      () => {
        const a: Announcement = { ...input, id: demoId('an'), schoolId, author, publishedAt: nowIso() }
        demoDb().announcements.push(a)
        return a
      },
    ),

  notifications: () => run(() => apiClient.get<AppNotification[]>('/v1/notifications'), () => demoDb().notifications, 120),

  markAllRead: () =>
    run(
      () => apiClient.post<void>('/v1/notifications/read-all'),
      () => {
        demoDb().notifications.forEach((n) => (n.read = true))
      },
    ),
}
