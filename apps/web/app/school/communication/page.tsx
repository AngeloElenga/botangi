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
import { toast } from 'sonner'

const AUDIENCE: Record<Announcement['audience'], string> = { tous: 'Tout le monde', parents: 'Parents', enseignants: 'Enseignants', personnel: 'Personnel' }
const CHANNELS: { id: Announcement['channels'][number]; label: string }[] = [
  { id: 'in_app', label: 'Application' },
  { id: 'sms', label: 'SMS' },
]
const TARGET_TYPES: Record<NonNullable<Announcement['targetType']>, string> = {
  school: 'Toute l’école',
  cycle: 'Un ou plusieurs cycles',
  option: 'Une ou plusieurs sections / options / filières',
  classroom: 'Une ou plusieurs classes',
}

export default function CommunicationPage() {
  const { schoolId, actor, can } = useSchool()
  const { data, error, mutate } = useSWR(schoolId ? ['announcements', schoolId] : null, () => communicationService.announcements(schoolId))
  const targets = useSWR(schoolId ? ['announcement-targets', schoolId] : null, () => communicationService.targets(schoolId))
  const { exec, pending } = useAction()
  const [f, setF] = useState<{ title: string; body: string; audience: Announcement['audience']; channels: Announcement['channels']; targetType: NonNullable<Announcement['targetType']>; targetIds: string[] }>({ title: '', body: '', audience: 'parents', channels: ['in_app'], targetType: 'school', targetIds: [] })
  const targetItems = f.targetType === 'cycle' ? targets.data?.cycles : f.targetType === 'option' ? targets.data?.options : f.targetType === 'classroom' ? targets.data?.classrooms : []
  const valid = f.title.trim().length >= 3 && f.body.trim().length >= 10 && f.channels.length > 0 && (f.targetType === 'school' || f.targetIds.length > 0)
  const publish = async () => {
    const result = await exec(() => communicationService.publish(schoolId, f, actor), { revalidate: ['announcements'] })
    if (result) {
      if (result.smsDelivery) {
        const delivery = result.smsDelivery
        if (delivery.error) {
          toast.error('Communiqué publié dans l’application, mais le fournisseur SMS est indisponible.')
        } else {
          toast.success('Communiqué publié', {
            description: delivery.simulated
              ? `SMS simulés : ${delivery.sent} envoyés au journal, ${delivery.failed} échec(s), ${delivery.limited} limité(s).`
              : `SMS traités : ${delivery.sent} envoyés, ${delivery.failed} échec(s), ${delivery.limited} limité(s).`,
          })
        }
      } else {
        toast.success('Communiqué publié.')
      }
      setF({ title: '', body: '', audience: 'parents', channels: ['in_app'], targetType: 'school', targetIds: [] })
    }
  }

  return (
    <RequirePermission permission="communication.view">
      <PageHeader title="Communication" description="Publiez dans les espaces Botangi et, si nécessaire, par SMS. Avec FakeGateway, les SMS sont simulés et consignés dans le journal Laravel; e-mail et WhatsApp restent à raccorder." />
      <div className="grid gap-6 lg:grid-cols-5">
        {can('communication.send') && (
          <Section title="Nouveau communiqué" className="lg:col-span-2">
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-2"><Label htmlFor="an-title">Titre</Label><Input id="an-title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
              <div className="flex flex-col gap-2"><Label htmlFor="an-body">Message</Label><Textarea id="an-body" rows={5} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /><span className="text-xs text-muted-foreground">{f.body.length} caractères{f.channels.includes('sms') ? ` · ${Math.max(1, Math.ceil(f.body.length / 160))} SMS` : ''}</span></div>
              <div className="flex flex-col gap-2"><Label>Destinataires</Label>
                <Select value={f.audience} onValueChange={(v) => setF({ ...f, audience: v as Announcement['audience'] })}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(AUDIENCE).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select>
              </div>
              <div className="flex flex-col gap-2"><Label>Portée scolaire</Label>
                <Select value={f.targetType} onValueChange={(value) => setF({ ...f, targetType: value as NonNullable<Announcement['targetType']>, targetIds: [] })}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(TARGET_TYPES).map(([key, label]) => <SelectItem key={key} value={key}>{label}</SelectItem>)}</SelectContent></Select>
              </div>
              {f.targetType !== 'school' && (
                <fieldset className="flex max-h-56 flex-col gap-2 overflow-y-auto rounded-lg border p-3">
                  <legend className="px-1 text-sm font-medium">Choisissez les éléments concernés</legend>
                  {!targetItems?.length ? <p className="text-sm text-muted-foreground">Aucun élément disponible pour l’année scolaire active.</p> : targetItems.map((item) => (
                    <label key={item.id} className="flex items-start gap-2 text-sm">
                      <Checkbox checked={f.targetIds.includes(item.id)} onCheckedChange={(checked) => setF({ ...f, targetIds: checked ? [...f.targetIds, item.id] : f.targetIds.filter((id) => id !== item.id) })} />
                      <span>{item.label}{'groupLabel' in item && <span className="block text-xs text-muted-foreground">{item.groupLabel}</span>}</span>
                    </label>
                  ))}
                </fieldset>
              )}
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
                  <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-medium">{a.title}</h3><div className="flex flex-wrap gap-2"><StatusBadge tone="primary">{AUDIENCE[a.audience]}</StatusBadge><StatusBadge tone="neutral">{TARGET_TYPES[a.targetType ?? 'school']}</StatusBadge></div></div>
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
