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
import { EstablishmentLogo } from '@/components/common/establishment-logo'

const pct = (v: number | null) => (v === null ? '—' : `${v.toFixed(1)} %`)
const CURRENCIES = ['USD', 'CDF'] as const

function balanceLabel(amounts: { USD: { due: number; paid: number; balance: number }; CDF: { due: number; paid: number; balance: number } }) {
  return CURRENCIES
    .filter((currency) => amounts[currency].due > 0 || amounts[currency].paid > 0)
    .map((currency) => formatMoney(amounts[currency].balance, currency))
    .join(' · ') || '—'
}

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
          <PageHeader title={c.name} description={`${c.className} · ${c.schoolName} (${c.organizationName}) · matricule ${c.matricule}`} actions={<div className="flex items-center gap-2"><EstablishmentLogo name={c.schoolName} logoUrl={c.schoolLogoUrl} /><Button nativeButton={false} render={<Link href={`/parent/payments/new?student=${encodeURIComponent(c.studentId)}`} />}>Payer par Mobile Money</Button></div>} />
          <StatGrid>
            <StatCard label="Présence" value={c.attendanceRate === null ? '—' : formatPercent(c.attendanceRate)} tone="success" />
            <StatCard label="Absences" value={c.absences} tone="danger" hint={`${c.lates} retard(s)`} />
            <StatCard label="Dernière moyenne" value={pct(c.latestAverage)} hint="Affichée après validation des règles de bulletin de l’école." />
            <StatCard label="Reste à payer" value={balanceLabel(c.amounts)} tone={c.amounts.USD.balance > 0 || c.amounts.CDF.balance > 0 ? 'warning' : 'success'} />
          </StatGrid>
          {c.activeDerogations.length > 0 && <p className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm font-medium text-emerald-800">Dérogation active : les modalités accordées par {c.schoolName} sont en vigueur.</p>}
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
              {c.evaluations.length === 0 ? <EmptyState title="Aucune note validée" description="Les notes apparaîtront après validation des évaluations par l’établissement." /> : c.evaluations.map((period) => (
                <Section key={period.periodLabel} title={period.periodLabel}>
                  <ul className="flex flex-col divide-y text-sm">{period.entries.map((entry, index) => <li key={`${entry.courseName}-${entry.evaluationLabel}-${index}`} className="flex flex-wrap items-center justify-between gap-2 py-2"><div><span className="font-medium">{entry.courseName}</span><span className="text-muted-foreground"> · {entry.evaluationLabel} ({entry.typeLabel})</span></div><span className="font-mono">{entry.score} / {entry.maxScore} · {formatDate(entry.assessmentDate)}</span></li>)}</ul>
                </Section>
              ))}
            </TabsContent>
            <TabsContent value="fees" className="flex flex-col gap-4">
              <Section title="Frais de l'année">
                <Table>
                  <TableHeader><TableRow><TableHead>Frais</TableHead><TableHead className="text-right">Dû</TableHead><TableHead className="text-right">Réduction</TableHead><TableHead className="text-right">Payé</TableHead><TableHead className="text-right">Reste</TableHead></TableRow></TableHeader>
                  <TableBody>{c.charges.map((charge) => <TableRow key={charge.id}><TableCell>{charge.label}{charge.installmentLabel && <span className="block text-xs text-muted-foreground">{charge.installmentLabel}</span>}</TableCell><TableCell className="text-right font-mono">{formatMoney(charge.due, charge.currency)}</TableCell><TableCell className="text-right font-mono">{formatMoney(charge.discount, charge.currency)}</TableCell><TableCell className="text-right font-mono">{formatMoney(charge.paid, charge.currency)}</TableCell><TableCell className={`text-right font-mono ${charge.balance > 0 ? 'text-destructive' : 'text-success'}`}>{formatMoney(charge.balance, charge.currency)}</TableCell></TableRow>)}</TableBody>
                </Table>
              </Section>
              <Section title="Reçus">
                {c.payments.length === 0 ? <EmptyState title="Aucun paiement" /> : (
                  <ul className="flex flex-col divide-y text-sm">
                    {c.payments.map((p) => <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span><span className="font-mono text-xs">{p.receiptNo}</span> · {p.feeLabel} · {formatDateTime(p.date)}</span><span className="flex items-center gap-2 font-mono">{formatMoney(p.amount, p.currency)}<Status value={p.status} /></span></li>)}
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
