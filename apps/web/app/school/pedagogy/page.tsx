'use client'

import { useEffect, useState } from 'react'
import useSWR from 'swr'
import { Plus, Printer } from 'lucide-react'
import { PageHeader, Section } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { Status } from '@/components/common/status-badge'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/common/states'
import { DataTable, type Column } from '@/components/tables/data-table'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { pedagogyService, type EvaluationRow } from '@/features/pedagogy/service'
import { studentsService } from '@/features/students/service'
import { useAction, useSchool } from '@/lib/hooks/use-school'
import { formatDate } from '@/lib/utils/format'

const pct = (v: number | null) => (v === null ? '—' : `${v.toFixed(1)} %`)

export default function PedagogyPage() {
  const { schoolId, can } = useSchool()
  const evaluations = useSWR(schoolId ? ['evaluations', schoolId] : null, () => pedagogyService.evaluations(schoolId))
  const [sheet, setSheet] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)

  const columns: Column<EvaluationRow>[] = [
    { id: 'date', header: 'Date', value: (r) => r.date, sortable: true, cell: (r) => formatDate(r.date) },
    { id: 'label', header: 'Évaluation', value: (r) => r.label, sortable: true, cell: (r) => <button type="button" onClick={() => setSheet(r.id)} className="text-left font-medium hover:text-primary hover:underline">{r.label}<span className="block text-xs font-normal text-muted-foreground">{r.typeLabel} · {r.periodLabel}</span></button> },
    { id: 'class', header: 'Classe', value: (r) => r.className, sortable: true, cell: (r) => r.className },
    { id: 'subject', header: 'Cours', value: (r) => r.subjectName, sortable: true, cell: (r) => r.subjectName },
    { id: 'graded', header: 'Notés', value: (r) => r.gradedCount, hideOnMobile: true, cell: (r) => <span className="font-mono text-xs">{r.gradedCount}/{r.studentCount}</span> },
    { id: 'avg', header: 'Moyenne', align: 'right', value: (r) => r.average ?? -1, sortable: true, cell: (r) => <span className="font-mono">{pct(r.average)}</span> },
    { id: 'status', header: 'Statut', value: (r) => r.status, cell: (r) => <Status value={r.status} /> },
  ]

  return (
    <RequirePermission permission="pedagogy.view">
      <PageHeader title="Pédagogie" description="Évaluations, saisie des notes et bulletins par période. Une évaluation validée n'est plus modifiable."
        actions={can('pedagogy.grade') && <Button onClick={() => setCreating(true)}><Plus />Nouvelle évaluation</Button>} />
      <Tabs defaultValue="evaluations">
        <TabsList><TabsTrigger value="evaluations">Évaluations</TabsTrigger><TabsTrigger value="reports">Bulletins</TabsTrigger></TabsList>
        <TabsContent value="evaluations">
          <DataTable data={evaluations.data} isLoading={evaluations.isLoading} error={evaluations.error} onRetry={evaluations.mutate} columns={columns} getRowId={(r) => r.id} exportName="evaluations" />
        </TabsContent>
        <TabsContent value="reports"><ReportCards /></TabsContent>
      </Tabs>
      {sheet && <GradeSheet evaluationId={sheet} onClose={() => setSheet(null)} />}
      {creating && <CreateEvaluation onClose={() => setCreating(false)} />}
    </RequirePermission>
  )
}

function GradeSheet({ evaluationId, onClose }: { evaluationId: string; onClose: () => void }) {
  const { schoolId, actor, can } = useSchool()
  const { data, error } = useSWR(['evaluations', schoolId, evaluationId, 'grades'], () => pedagogyService.gradeSheet(schoolId, evaluationId))
  const [scores, setScores] = useState<Record<string, string>>({})
  const { exec, pending } = useAction()
  useEffect(() => { if (data) setScores(Object.fromEntries(data.rows.map((r) => [r.studentId, r.score === null ? '' : String(r.score)]))) }, [data])

  const ev = data?.evaluation
  const locked = !ev || ev.status === 'validee' || !can('pedagogy.grade')
  const invalid = ev ? Object.values(scores).some((v) => v !== '' && (Number.isNaN(Number(v)) || Number(v) < 0 || Number(v) > ev.maxScore)) : false
  const payload = () => Object.entries(scores).map(([studentId, v]) => ({ studentId, score: v === '' ? null : Number(v) }))
  const save = () => exec(() => pedagogyService.saveGrades(schoolId, evaluationId, payload()), { success: 'Notes enregistrées.', revalidate: ['evaluations'] })
  const validate = async () => {
    const saved = await exec(() => pedagogyService.saveGrades(schoolId, evaluationId, payload()))
    if (saved === undefined) return
    const ok = await exec(() => pedagogyService.validate(schoolId, evaluationId, actor), { success: 'Évaluation validée.', revalidate: ['evaluations', 'report-cards'] })
    if (ok !== undefined) onClose()
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) onClose() }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{ev?.label ?? 'Fiche de cotes'}</DialogTitle>
          <DialogDescription>{ev ? `${ev.className} · ${ev.subjectName} · noté sur ${ev.maxScore}` : 'Chargement…'}</DialogDescription>
        </DialogHeader>
        {error ? <ErrorState error={error} /> : !data ? <LoadingBlock /> : (
          <ul className="flex flex-col divide-y">
            {data.rows.map((r) => {
              const v = scores[r.studentId] ?? ''
              const bad = v !== '' && (Number.isNaN(Number(v)) || Number(v) < 0 || Number(v) > data.evaluation.maxScore)
              return (
                <li key={r.studentId} className="flex items-center justify-between gap-3 py-2">
                  <div className="flex min-w-0 flex-col"><span className="truncate text-sm font-medium">{r.name}</span><span className="font-mono text-xs text-muted-foreground">{r.matricule}</span></div>
                  <Input inputMode="decimal" value={v} disabled={locked} aria-invalid={bad} aria-label={`Note de ${r.name}`} className="w-20 text-right font-mono"
                    onChange={(e) => setScores({ ...scores, [r.studentId]: e.target.value.replace(',', '.') })} />
                </li>
              )
            })}
          </ul>
        )}
        <DialogFooter>
          {invalid && <span className="mr-auto self-center text-xs text-destructive">Certaines notes dépassent le maximum.</span>}
          <Button variant="outline" disabled={pending} onClick={onClose}>Fermer</Button>
          {!locked && <><Button variant="outline" disabled={pending || invalid} onClick={save}>Enregistrer</Button><Button disabled={pending || invalid} onClick={validate}>Valider</Button></>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function CreateEvaluation({ onClose }: { onClose: () => void }) {
  const { schoolId } = useSchool()
  const classes = useSWR(['classes', schoolId], () => studentsService.classes(schoolId))
  const subjects = useSWR(['subjects', schoolId], () => pedagogyService.subjects(schoolId))
  const periods = useSWR(['periods', schoolId], () => pedagogyService.periods(schoolId))
  const types = useSWR(['evaluation-types', schoolId], () => pedagogyService.evaluationTypes(schoolId))
  const { exec, pending } = useAction()
  const [f, setF] = useState({ classId: '', subjectId: '', periodId: '', typeId: '', label: '', maxScore: '20', date: new Date().toISOString().slice(0, 10) })
  const valid = f.classId && f.subjectId && f.periodId && f.typeId && f.label.trim() && Number(f.maxScore) > 0
  const submit = async () => {
    const ok = await exec(() => pedagogyService.createEvaluation(schoolId, { ...f, maxScore: Number(f.maxScore) }), { success: 'Évaluation créée.', revalidate: ['evaluations'] })
    if (ok) onClose()
  }
  const pick = (key: keyof typeof f, label: string, items?: { id: string; name?: string; label?: string; status?: string }[]) => (
    <div className="flex flex-col gap-2"><Label>{label}</Label>
      <Select value={f[key]} onValueChange={(v) => setF({ ...f, [key]: v })}><SelectTrigger className="w-full"><SelectValue placeholder="Choisir…" /></SelectTrigger>
        <SelectContent>{items?.map((i) => <SelectItem key={i.id} value={i.id} disabled={i.status === 'cloturee'}>{i.name ?? i.label}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  )
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) onClose() }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Nouvelle évaluation</DialogTitle><DialogDescription>Interrogation, devoir ou examen pour une classe et un cours.</DialogDescription></DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          {pick('classId', 'Classe', classes.data)}
          {pick('subjectId', 'Cours', subjects.data)}
          {pick('periodId', 'Période', periods.data)}
          {pick('typeId', 'Type', types.data)}
          <div className="flex flex-col gap-2 sm:col-span-2"><Label htmlFor="ev-label">Intitulé</Label><Input id="ev-label" value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} /></div>
          <div className="flex flex-col gap-2"><Label htmlFor="ev-max">Noté sur</Label><Input id="ev-max" type="number" min={1} value={f.maxScore} onChange={(e) => setF({ ...f, maxScore: e.target.value })} /></div>
          <div className="flex flex-col gap-2"><Label htmlFor="ev-date">Date</Label><Input id="ev-date" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></div>
        </div>
        <DialogFooter><Button variant="outline" disabled={pending} onClick={onClose}>Annuler</Button><Button disabled={!valid || pending} onClick={submit}>Créer</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ReportCards() {
  const { schoolId } = useSchool()
  const classes = useSWR(['classes', schoolId], () => studentsService.classes(schoolId))
  const periods = useSWR(['periods', schoolId], () => pedagogyService.periods(schoolId))
  const [classId, setClassId] = useState('')
  const [periodId, setPeriodId] = useState('')
  const cards = useSWR(classId && periodId ? ['report-cards', schoolId, classId, periodId] : null, () => pedagogyService.reportCards(schoolId, classId, periodId))
  const subjects = cards.data?.[0]?.lines ?? []

  return (
    <Section title="Bulletins de la période" description="Moyennes calculées à partir des évaluations validées uniquement."
      actions={
        <div className="flex flex-wrap gap-2">
          <Select value={classId} onValueChange={(v) => setClassId(v ?? "")}><SelectTrigger size="sm" className="w-40" aria-label="Classe"><SelectValue placeholder="Classe" /></SelectTrigger><SelectContent>{classes.data?.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select>
          <Select value={periodId} onValueChange={(v) => setPeriodId(v ?? "")}><SelectTrigger size="sm" className="w-40" aria-label="Période"><SelectValue placeholder="Période" /></SelectTrigger><SelectContent>{periods.data?.map((p) => <SelectItem key={p.id} value={p.id}>{p.label}</SelectItem>)}</SelectContent></Select>
          {cards.data && cards.data.length > 0 && <Button size="sm" variant="outline" onClick={() => window.print()}><Printer />Imprimer</Button>}
        </div>
      }>
      {!classId || !periodId ? <EmptyState title="Choisissez une classe et une période" /> : cards.error ? <ErrorState error={cards.error} /> : !cards.data ? <LoadingBlock /> : cards.data.length === 0 ? <EmptyState title="Aucun élève" /> : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader><TableRow><TableHead>Rang</TableHead><TableHead>Élève</TableHead>{subjects.map((s) => <TableHead key={s.subjectId} className="text-right">{s.subjectName}</TableHead>)}<TableHead className="text-right">Moyenne</TableHead></TableRow></TableHeader>
            <TableBody>
              {cards.data.map((c) => (
                <TableRow key={c.studentId}>
                  <TableCell className="font-mono">{c.rank ?? '—'}</TableCell>
                  <TableCell className="whitespace-nowrap font-medium">{c.name}</TableCell>
                  {c.lines.map((l) => <TableCell key={l.subjectId} className="text-right font-mono text-sm">{pct(l.average)}</TableCell>)}
                  <TableCell className={`text-right font-mono font-semibold ${c.overall !== null && c.overall < 50 ? 'text-destructive' : ''}`}>{pct(c.overall)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </Section>
  )
}
