import { apiClient } from '@/lib/api/client'
import { run } from '@/lib/api/run'
import { demoDb, demoId, nowIso } from '@/lib/demo/db'
import type { Announcement, AppNotification } from '@/types/domain'

/**
 * Endpoint hypotheses:
 *  GET/POST /schools/{id}/announcements
 *  GET /notifications  POST /notifications/read-all
 * SMS / e-mail / WhatsApp channels are prepared in the UI but sending is
 * delegated to the backend (not active in demo).
 */
export const communicationService = {
  announcements: (schoolId: string) =>
    run(
      () => apiClient.get<Announcement[]>(`/schools/${schoolId}/announcements`),
      () => demoDb().announcements.filter((a) => a.schoolId === schoolId).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)),
    ),

  publish: (schoolId: string, input: Pick<Announcement, 'title' | 'body' | 'audience' | 'channels'>, author: string) =>
    run(
      () => apiClient.post<Announcement>(`/schools/${schoolId}/announcements`, input),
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
