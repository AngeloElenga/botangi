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
  target_type?: NonNullable<Announcement['targetType']>
  target_ids?: string[]
  channels: Announcement['channels']
  published_at: string
  author: string
}

export interface AnnouncementTargetItem {
  id: string
  label: string
  kind?: string
}

export interface AnnouncementTargets {
  cycles: AnnouncementTargetItem[]
  options: AnnouncementTargetItem[]
  classrooms: (AnnouncementTargetItem & { groupLabel: string })[]
}

export interface AnnouncementSmsDelivery {
  channel: 'sms'
  recipients: number
  sent: number
  failed: number
  limited: number
  simulated: boolean
  error?: 'provider_unavailable'
}

export interface AnnouncementPublishResult {
  announcement: Announcement
  smsDelivery: AnnouncementSmsDelivery | null
}

const mapAnnouncement = (announcement: ApiAnnouncement): Announcement => ({
  id: announcement.id,
  schoolId: announcement.school_id,
  schoolName: announcement.school_name,
  title: announcement.title,
  body: announcement.body,
  audience: announcement.audience,
  targetType: announcement.target_type ?? 'school',
  targetIds: announcement.target_ids ?? [],
  channels: announcement.channels,
  publishedAt: announcement.published_at,
  author: announcement.author,
})

export const communicationService = {
  targets: (schoolId: string) =>
    run(
      async () => {
        const response = await apiClient.get<{ data: { cycles: AnnouncementTargetItem[]; options: AnnouncementTargetItem[]; classrooms: { id: string; full_name: string; group_label: string }[] } }>(`/v1/establishments/${encodeURIComponent(schoolId)}/announcements/targets`)
        return {
          cycles: response.data.cycles,
          options: response.data.options,
          classrooms: response.data.classrooms.map((item) => ({ id: item.id, label: item.full_name, groupLabel: item.group_label })),
        }
      },
      (): AnnouncementTargets => ({ cycles: [], options: [], classrooms: [] }),
    ),

  announcements: (schoolId: string) =>
    run(
      async () => {
        const response = await apiClient.get<{ data: ApiAnnouncement[] }>(`/v1/establishments/${encodeURIComponent(schoolId)}/announcements`)
        return response.data.map(mapAnnouncement)
      },
      () => demoDb().announcements.filter((a) => a.schoolId === schoolId).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)),
    ),

  publish: (schoolId: string, input: Pick<Announcement, 'title' | 'body' | 'audience' | 'channels'> & { targetType: NonNullable<Announcement['targetType']>; targetIds: string[] }, author: string) =>
    run(
      async () => {
        const response = await apiClient.post<{ data: ApiAnnouncement; delivery: AnnouncementSmsDelivery | null }>(`/v1/establishments/${encodeURIComponent(schoolId)}/announcements`, {
          title: input.title,
          body: input.body,
          audience: input.audience,
          channels: input.channels,
          target_type: input.targetType,
          target_ids: input.targetIds,
        })
        return { announcement: mapAnnouncement(response.data), smsDelivery: response.delivery }
      },
      () => {
        const a: Announcement = { ...input, id: demoId('an'), schoolId, author, publishedAt: nowIso() }
        demoDb().announcements.push(a)
        const smsDelivery: AnnouncementSmsDelivery = {
          channel: 'sms',
          recipients: 0,
          sent: 0,
          failed: 0,
          limited: 0,
          simulated: true,
        }
        return {
          announcement: a,
          smsDelivery: input.channels.includes('sms') ? smsDelivery : null,
        }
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
