'use client'

import { use } from 'react'
import Link from 'next/link'
import useSWR from 'swr'
import { ArrowLeft } from 'lucide-react'
import { PageHeader, Section } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { StatCard, StatGrid } from '@/components/common/stat-card'
import { Status } from '@/components/common/status-badge'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/common/states'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { parentService } from '@/features/parent/service'
import { useAuth } from '@/lib/auth/auth-context'
import { formatDate, formatDateTime, formatMoney, formatPercent } from '@/lib/utils/format'

const pct = (v: number | null) => (v === null ? '—' : `${v.toFixed(1)} %`)

export default function ParentChildPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const { session } = useAuth()
  const guardianId = session?.guardianId ?? ''
  const { data: c, error, mutate } = useSWR(guardianId ? ['parent-child', guardianId, id] : null, () => parentService.child(guardianId, id))

  return (
    <RequirePermission permission="parent.portal">
      <Button variant="ghost" size="sm" className="self-start" nativeButton={false} render={<Link href="/parent" />}><ArrowLeft />Mes enfants</Button>
      {error ? <ErrorState error={error} onRetry={mutate} /> : !c ? <LoadingBlock rows={5} /> : (
        <>
          <PageHeader title={c.name} description={`${c.className} · ${c.schoolName} (${c.organizationName}) · matricule ${c.matricule}`} />
          <StatGrid>
            <StatCard label="Présence" value={formatPercent(c.attendanceRate)} tone="success" />
            <StatCard label="Absences" value={c.absences} tone="danger" hint={`${c.lates} retard(s)`} />
            <StatCard label="Dernière moyenne" value={pct(c.latestAverage)} />
            <StatCard label="Reste à payer" value={formatMoney(c.balance)} tone={c.balance > 0 ? 'warning' : 'success'} />
          </StatGrid>
          <Tabs defaultValue="attendance">
            <TabsList className="flex-wrap"><TabsTrigger value="attendance">Présences</TabsTrigger><TabsTrigger value="results">Résultats</TabsTrigger><TabsTrigger value="fees">Frais</TabsTrigger><TabsTrigger value="news">Communiqués</TabsTrigger></TabsList>
            <TabsContent value="attendance">
              <Section title="Absences et retards">
                {c.attendance.filter((a) => a.status !== 'present').length === 0 ? <EmptyState title="Aucune absence ni retard" /> : (
                  <ul className="flex flex-col divide-y text-sm">
                    {c.attendance.filter((a) => a.status !== 'present').reverse().map((a) => (
                      <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span>{formatDate(a.date)}{a.reason ? ` — ${a.reason}` : ''}</span><span className="flex gap-1"><Status value={a.status} />{a.justification !== 'aucune' && <Status value={a.justification} />}</span></li>
                    ))}
                  </ul>
                )}
              </Section>
            </TabsContent>
            <TabsContent value="results" className="flex flex-col gap-4">
              {c.reportCards.map((r) => (
                <Section key={r.periodLabel} title={r.periodLabel} description={r.card?.rank ? `Rang ${r.card.rank} · moyenne ${pct(r.card.overall)}` : undefined}>
                  {!r.card || r.card.overall === null ? <EmptyState title="Pas encore de résultats validés" /> : (
                    <ul className="grid gap-2 text-sm sm:grid-cols-2">{r.card.lines.map((l) => <li key={l.subjectId} className="flex justify-between gap-2 rounded-md border px-3 py-2">{l.subjectName}<span className="font-mono">{pct(l.average)}</span></li>)}</ul>
                  )}
                </Section>
              ))}
            </TabsContent>
            <TabsContent value="fees" className="flex flex-col gap-4">
              <Section title="Frais de l'année">
                <Table>
                  <TableHeader><TableRow><TableHead>Frais</TableHead><TableHead className="text-right">Dû</TableHead><TableHead className="text-right">Payé</TableHead></TableRow></TableHeader>
                  <TableBody>{c.charges.map((ch) => <TableRow key={ch.label}><TableCell>{ch.label}</TableCell><TableCell className="text-right font-mono">{formatMoney(ch.due)}</TableCell><TableCell className="text-right font-mono">{formatMoney(ch.paid)}</TableCell></TableRow>)}</TableBody>
                </Table>
              </Section>
              <Section title="Reçus">
                {c.payments.length === 0 ? <EmptyState title="Aucun paiement" /> : (
                  <ul className="flex flex-col divide-y text-sm">
                    {c.payments.map((p) => <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span><span className="font-mono text-xs">{p.receiptNo}</span> · {p.feeLabel} · {formatDateTime(p.date)}</span><span className="flex items-center gap-2 font-mono">{formatMoney(p.amount)}<Status value={p.status} /></span></li>)}
                  </ul>
                )}
              </Section>
            </TabsContent>
            <TabsContent value="news">
              <Section title="Communiqués de l'école">
                {c.announcements.length === 0 ? <EmptyState title="Aucun communiqué" /> : (
                  <ul className="flex flex-col divide-y">{c.announcements.map((a) => <li key={a.id} className="flex flex-col gap-1 py-3"><h3 className="font-medium">{a.title}</h3><p className="text-sm leading-relaxed text-muted-foreground">{a.body}</p><span className="text-xs text-muted-foreground">{formatDateTime(a.publishedAt)}</span></li>)}</ul>
                )}
              </Section>
            </TabsContent>
          </Tabs>
        </>
      )}
    </RequirePermission>
  )
}
