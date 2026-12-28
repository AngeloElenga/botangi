'use client'

import { useEffect, useState } from 'react'
import useSWR from 'swr'
import { Plus } from 'lucide-react'
import { PageHeader, Section } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { Status } from '@/components/common/status-badge'
import { ErrorState, LoadingBlock } from '@/components/common/states'
import { DataTable, type Column } from '@/components/tables/data-table'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { pedagogyService, type EvaluationRow } from '@/features/pedagogy/service'
import { getClassFullName, studentsService } from '@/features/students/service'
import { useAction, useSchool } from '@/lib/hooks/use-school'
import { formatDate } from '@/lib/utils/format'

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
    { id: 'avg', header: 'Moyenne saisie', align: 'right', value: (r) => r.averageScore ?? -1, sortable: true, cell: (r) => <span className="font-mono">{r.averageScore === null ? '—' : `${r.averageScore.toFixed(2)} / ${r.maxScore.toFixed(2)}`}</span> },
    { id: 'status', header: 'Statut', value: (r) => r.status, cell: (r) => <Status value={r.status} /> },
  ]

  return (
    <RequirePermission permission="pedagogy.view">
      <PageHeader title="Pédagogie" description="Créez les évaluations et saisissez les notes par classe et période. Une évaluation validée n’est plus modifiable."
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
  const subjects = useSWR(['academic-courses', schoolId], () => pedagogyService.teachingAcademicCourses(schoolId))
  const periods = useSWR(['periods', schoolId], () => pedagogyService.periods(schoolId))
  const { exec, pending } = useAction()
  const [f, setF] = useState({ classId: '', subjectId: '', periodId: '', typeLabel: '', label: '', maxScore: '', date: new Date().toISOString().slice(0, 10) })
  const valid = f.classId && f.subjectId && f.periodId && f.typeLabel.trim() && f.label.trim() && Number(f.maxScore) > 0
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
          {pick('classId', 'Classe', classes.data?.map((classroom) => ({ id: classroom.id, name: getClassFullName(classroom) })))}
          {pick('subjectId', 'Cours', subjects.data)}
          {pick('periodId', 'Période', periods.data)}
          <div className="flex flex-col gap-2"><Label htmlFor="ev-type">Type d’évaluation</Label><Input id="ev-type" required maxLength={120} value={f.typeLabel} onChange={(event) => setF({ ...f, typeLabel: event.target.value })} placeholder="Ex. interrogation, pratique, examen…" /></div>
          <div className="flex flex-col gap-2 sm:col-span-2"><Label htmlFor="ev-label">Intitulé</Label><Input id="ev-label" value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} /></div>
          <div className="flex flex-col gap-2"><Label htmlFor="ev-max">Maximum de points</Label><Input id="ev-max" type="number" min={0.01} step="0.01" required value={f.maxScore} onChange={(e) => setF({ ...f, maxScore: e.target.value })} placeholder="Saisir le maximum de cette évaluation" /></div>
          <div className="flex flex-col gap-2"><Label htmlFor="ev-date">Date</Label><Input id="ev-date" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></div>
        </div>
        <DialogFooter><Button variant="outline" disabled={pending} onClick={onClose}>Annuler</Button><Button disabled={!valid || pending} onClick={submit}>Créer</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ReportCards() {
  return <Section title="Bulletins" description="Les bulletins et moyennes officielles seront activés après configuration du barème propre à cet établissement.">
    <p className="max-w-3xl text-sm text-muted-foreground">Les évaluations et notes peuvent maintenant être enregistrées. Les maxima, coefficients et règles de calcul doivent être définis par l’établissement avant de produire des moyennes ou des décisions de passage. Botangi ne les déduit pas automatiquement.</p>
  </Section>
}
