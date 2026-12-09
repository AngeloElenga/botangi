'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { Megaphone } from 'lucide-react'
import { PageHeader, Section } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { StatusBadge } from '@/components/common/status-badge'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/common/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { communicationService } from '@/features/communication/service'
import { useAction, useSchool } from '@/lib/hooks/use-school'
import { formatDateTime } from '@/lib/utils/format'
import type { Announcement } from '@/types/domain'

const AUDIENCE: Record<Announcement['audience'], string> = { tous: 'Tout le monde', parents: 'Parents', enseignants: 'Enseignants', personnel: 'Personnel' }
const CHANNELS: { id: Announcement['channels'][number]; label: string }[] = [
  { id: 'in_app', label: 'Application' }, { id: 'sms', label: 'SMS' }, { id: 'whatsapp', label: 'WhatsApp' }, { id: 'email', label: 'E-mail' },
]

export default function CommunicationPage() {
  const { schoolId, actor, can } = useSchool()
  const { data, error, mutate } = useSWR(schoolId ? ['announcements', schoolId] : null, () => communicationService.announcements(schoolId))
  const { exec, pending } = useAction()
  const [f, setF] = useState<{ title: string; body: string; audience: Announcement['audience']; channels: Announcement['channels'] }>({ title: '', body: '', audience: 'parents', channels: ['in_app'] })
  const valid = f.title.trim().length >= 3 && f.body.trim().length >= 10 && f.channels.length > 0
  const publish = async () => {
    const ok = await exec(() => communicationService.publish(schoolId, f, actor), { success: 'Communiqué publié.', revalidate: ['announcements'] })
    if (ok) setF({ title: '', body: '', audience: 'parents', channels: ['in_app'] })
  }

  return (
    <RequirePermission permission="school.dashboard">
      <PageHeader title="Communication" description="Communiqués aux parents et au personnel. SMS et WhatsApp sont envoyés via le fournisseur configuré côté serveur." />
      <div className="grid gap-6 lg:grid-cols-5">
        {can('communication.send') && (
          <Section title="Nouveau communiqué" className="lg:col-span-2">
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-2"><Label htmlFor="an-title">Titre</Label><Input id="an-title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
              <div className="flex flex-col gap-2"><Label htmlFor="an-body">Message</Label><Textarea id="an-body" rows={5} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /><span className="text-xs text-muted-foreground">{f.body.length} caractères{f.channels.includes('sms') ? ` · ${Math.max(1, Math.ceil(f.body.length / 160))} SMS` : ''}</span></div>
              <div className="flex flex-col gap-2"><Label>Destinataires</Label>
                <Select value={f.audience} onValueChange={(v) => setF({ ...f, audience: v as Announcement['audience'] })}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(AUDIENCE).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select>
              </div>
              <fieldset className="flex flex-col gap-2"><legend className="mb-2 text-sm font-medium">Canaux</legend>
                <div className="flex flex-wrap gap-4">
                  {CHANNELS.map((c) => (
                    <label key={c.id} className="flex items-center gap-2 text-sm">
                      <Checkbox checked={f.channels.includes(c.id)} onCheckedChange={(v) => setF({ ...f, channels: v ? [...f.channels, c.id] : f.channels.filter((x) => x !== c.id) })} />{c.label}
                    </label>
                  ))}
                </div>
              </fieldset>
              <Button disabled={!valid || pending} onClick={publish}><Megaphone />Publier</Button>
            </div>
          </Section>
        )}
        <Section title="Communiqués publiés" className={can('communication.send') ? 'lg:col-span-3' : 'lg:col-span-5'}>
          {error ? <ErrorState error={error} onRetry={mutate} /> : !data ? <LoadingBlock /> : data.length === 0 ? <EmptyState icon={Megaphone} title="Aucun communiqué" /> : (
            <ul className="flex flex-col divide-y">
              {data.map((a) => (
                <li key={a.id} className="flex flex-col gap-1.5 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-medium">{a.title}</h3><StatusBadge tone="primary">{AUDIENCE[a.audience]}</StatusBadge></div>
                  <p className="text-sm leading-relaxed text-muted-foreground text-pretty">{a.body}</p>
                  <span className="text-xs text-muted-foreground">{a.author} · {formatDateTime(a.publishedAt)} · {a.channels.map((c) => CHANNELS.find((x) => x.id === c)?.label).join(', ')}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </RequirePermission>
  )
}
