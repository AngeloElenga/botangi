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
import { pedagogyService, type EvaluationRow, type ReportCardPreviewRecord, type ReportCardResult } from '@/features/pedagogy/service'
import { tenancyService } from '@/features/tenancy/service'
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
  const { schoolId, can } = useSchool()
  const years = useSWR(schoolId ? ['school-years', schoolId] : null, () => tenancyService.schoolYears(schoolId))
  const [schoolYearId, setSchoolYearId] = useState('')
  const [classroomId, setClassroomId] = useState('')
  const [scaleMaximum, setScaleMaximum] = useState('')
  const [passMark, setPassMark] = useState('')
  const [sourceReference, setSourceReference] = useState('')
  const [coefficients, setCoefficients] = useState<Record<string, string>>({})
  const periods = useSWR(schoolId && schoolYearId ? ['periods', schoolId, schoolYearId] : null, () => pedagogyService.periods(schoolId, schoolYearId))
  const scheme = useSWR(schoolId && schoolYearId ? ['grading-scheme', schoolId, schoolYearId] : null, () => pedagogyService.gradingScheme(schoolId, schoolYearId))
  const classes = useSWR(schoolId && schoolYearId ? ['report-card-classes', schoolId, schoolYearId] : null, () => pedagogyService.reportCardClasses(schoolId, schoolYearId))
  const preview = useSWR(schoolId && schoolYearId && classroomId ? ['report-card-preview', schoolId, schoolYearId, classroomId] : null, () => pedagogyService.reportCardPreview(schoolId, schoolYearId, classroomId))
  const { exec, pending } = useAction()

  useEffect(() => {
    if (!schoolYearId && years.data?.length) setSchoolYearId(years.data.find((year) => year.isCurrent)?.id ?? years.data[0].id)
  }, [schoolYearId, years.data])

  useEffect(() => {
    setScaleMaximum('')
    setPassMark('')
    setSourceReference('')
    setCoefficients({})
  }, [schoolYearId])

  useEffect(() => { setClassroomId('') }, [schoolYearId])

  useEffect(() => {
    if (!classes.data) return
    if (!classes.data.some((classroom) => classroom.id === classroomId)) setClassroomId(classes.data[0]?.id ?? '')
  }, [classroomId, classes.data])

  useEffect(() => {
    const current = scheme.data
    if (!current || current.schoolYearId !== schoolYearId) return
    setScaleMaximum(String(current.scaleMaximum))
    setPassMark(current.passMark === null ? '' : String(current.passMark))
    setSourceReference(current.sourceReference)
    setCoefficients(Object.fromEntries(current.periodCoefficients.map((item) => [item.academicPeriodId, String(item.coefficient)])))
  }, [scheme.data?.id, schoolYearId])

  const activePeriods = periods.data?.filter((period) => period.isActive !== false) ?? []
  const terminalPeriods = activePeriods.filter((period) => !activePeriods.some((child) => child.parentId === period.id))
  const numericCoefficients = terminalPeriods.map((period) => Number(coefficients[period.id]))
  const hasAllCoefficients = terminalPeriods.length > 0 && terminalPeriods.every((period) => coefficients[period.id]?.trim() !== '' && Number.isFinite(Number(coefficients[period.id])) && Number(coefficients[period.id]) >= 0)
  const valid = Number(scaleMaximum) > 0 && sourceReference.trim().length >= 3 && hasAllCoefficients && numericCoefficients.some((value) => value > 0)
    && (!passMark || (Number(passMark) >= 0 && Number(passMark) <= Number(scaleMaximum)))

  const save = async () => {
    const result = await exec(() => pedagogyService.saveGradingScheme(schoolId, {
      schoolYearId,
      scaleMaximum: Number(scaleMaximum),
      passMark: passMark === '' ? null : Number(passMark),
      sourceReference,
      periodCoefficients: terminalPeriods.map((period) => ({ academicPeriodId: period.id, coefficient: Number(coefficients[period.id]) })),
    }), { success: 'Une nouvelle version des règles de cotation a été enregistrée.', revalidate: ['grading-scheme'] })
    if (result) await scheme.mutate(result, { revalidate: false })
  }

  const previewColumns: Column<ReportCardPreviewRecord>[] = [
    { id: 'student', header: 'Élève', value: (row) => row.studentName, sortable: true, cell: (row) => <div className="min-w-36"><span className="font-medium">{row.studentName}</span><span className="block font-mono text-xs text-muted-foreground">{row.matricule}</span></div> },
    { id: 'course', header: 'Cours', value: (row) => row.courseName, sortable: true, cell: (row) => <span>{row.courseName}<span className="ml-1 font-mono text-xs text-muted-foreground">{row.courseCode}</span></span> },
    { id: 'period', header: 'Période', value: (row) => row.periodLabel, sortable: true, cell: (row) => <span>{row.periodLabel}<span className="block text-xs text-muted-foreground">Coefficient : {row.periodCoefficient === null ? 'non défini' : row.periodCoefficient}</span></span> },
    { id: 'evaluation', header: 'Évaluation', value: (row) => row.evaluationLabel, sortable: true, cell: (row) => <span>{row.evaluationLabel}<span className="block text-xs text-muted-foreground">{row.typeLabel}</span></span> },
    { id: 'score', header: 'Note validée', align: 'right', value: (row) => row.score ?? -1, sortable: true, cell: (row) => <span className="whitespace-nowrap font-mono">{row.score === null ? '—' : `${row.score} / ${row.maxScore}`}</span> },
    { id: 'date', header: 'Date', value: (row) => row.date, hideOnMobile: true, cell: (row) => formatDate(row.date) },
  ]
  const resultColumns: Column<ReportCardResult>[] = [
    { id: 'student', header: 'Élève', value: (row) => row.studentName, sortable: true, cell: (row) => <div className="min-w-36"><span className="font-medium">{row.studentName}</span><span className="block font-mono text-xs text-muted-foreground">{row.matricule}</span></div> },
    { id: 'course', header: 'Cours', value: (row) => row.courseName, sortable: true, cell: (row) => <span>{row.courseName}<span className="ml-1 font-mono text-xs text-muted-foreground">{row.courseCode}</span></span> },
    { id: 'periods', header: 'Détail par période', value: (row) => row.periods.map((period) => period.average ?? -1).join(','), cell: (row) => <div className="flex min-w-48 flex-col gap-1">{row.periods.map((period) => <span key={period.id} className={period.included ? '' : 'text-muted-foreground'}>{period.label} : {period.average === null ? 'aucune note validée' : `${period.average.toFixed(2)} / ${row.scaleMaximum?.toFixed(2) ?? '—'}`} · coef. {period.coefficient} · évaluations {period.assessmentCount}/{period.expectedAssessmentCount}</span>)}</div> },
    { id: 'average', header: 'Moyenne pondérée', align: 'right', value: (row) => row.weightedAverage ?? -1, sortable: true, cell: (row) => <span className="whitespace-nowrap font-mono">{row.weightedAverage === null ? '—' : `${row.weightedAverage.toFixed(2)} / ${row.scaleMaximum?.toFixed(2) ?? '—'}`}<span className="block text-xs font-sans text-muted-foreground">{row.weightedAverage === null ? 'En attente de notes' : row.isComplete ? 'Périodes pondérées complètes' : `Provisoire · ${row.completeWeightedPeriods}/${row.weightedPeriodsCount} périodes complètes`}</span></span> },
  ]

  return <Section title="Bulletins" description="Définissez le barème adopté par l’établissement pour une année scolaire.">
    <div className="flex max-w-5xl flex-col gap-5">
      <p className="text-sm text-muted-foreground">Botangi ne choisit aucun maximum, coefficient ni seuil à votre place. Référencez le règlement, la circulaire ou la décision interne qui justifie ces paramètres. Chaque enregistrement crée une version conservée pour l’historique.</p>
      {years.error ? <ErrorState error={years.error} onRetry={years.mutate} /> : years.isLoading ? <LoadingBlock /> : years.data?.length ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2 sm:col-span-2"><Label htmlFor="grading-year">Année scolaire</Label>
            <Select value={schoolYearId} onValueChange={setSchoolYearId}><SelectTrigger id="grading-year" className="w-full"><SelectValue placeholder="Choisir une année…" /></SelectTrigger><SelectContent>{years.data.map((year) => <SelectItem key={year.id} value={year.id}>{year.label}{year.isCurrent ? ' · Active' : ''}</SelectItem>)}</SelectContent></Select>
          </div>
          <div className="flex flex-col gap-2"><Label htmlFor="report-class">Classe pour l’aperçu</Label>
            {classes.error ? <ErrorState error={classes.error} onRetry={classes.mutate} /> : <Select value={classroomId} onValueChange={setClassroomId} disabled={classes.isLoading || !classes.data?.length}><SelectTrigger id="report-class" className="w-full"><SelectValue placeholder={classes.isLoading ? 'Chargement des classes…' : 'Choisir une classe…'} /></SelectTrigger><SelectContent>{classes.data?.map((classroom) => <SelectItem key={classroom.id} value={classroom.id}>{classroom.name}</SelectItem>)}</SelectContent></Select>}
          </div>
          <div className="flex flex-col justify-end gap-2 text-sm text-muted-foreground">{preview.data ? <span>{preview.data.students.length} élève(s) inscrit(s) · {preview.data.records.length} note(s) validée(s) affichée(s)</span> : <span>Choisissez une année et une classe pour consulter les notes validées.</span>}</div>
          {scheme.error ? <div className="sm:col-span-2"><ErrorState error={scheme.error} onRetry={scheme.mutate} /></div> : null}
          {schoolYearId && (scheme.isLoading || periods.isLoading) ? <div className="sm:col-span-2"><LoadingBlock /></div> : null}
          {periods.error ? <div className="sm:col-span-2"><ErrorState error={periods.error} onRetry={periods.mutate} /></div> : null}
          {scheme.data && <p className="text-sm text-muted-foreground sm:col-span-2">Version active {scheme.data.version} · Source : {scheme.data.sourceReference}</p>}
          <div className="flex flex-col gap-2"><Label htmlFor="grading-scale">Maximum du barème</Label><Input id="grading-scale" type="number" min="0.01" step="0.01" value={scaleMaximum} disabled={!can('settings.manage') || pending} onChange={(event) => setScaleMaximum(event.target.value)} placeholder="Saisir selon la référence retenue" /></div>
          <div className="flex flex-col gap-2"><Label htmlFor="grading-pass">Seuil de réussite (facultatif)</Label><Input id="grading-pass" type="number" min="0" step="0.01" value={passMark} disabled={!can('settings.manage') || pending} onChange={(event) => setPassMark(event.target.value)} placeholder="Aucun seuil enregistré" /></div>
          <div className="flex flex-col gap-2 sm:col-span-2"><Label htmlFor="grading-source">Référence de la règle</Label><Input id="grading-source" maxLength={255} value={sourceReference} disabled={!can('settings.manage') || pending} onChange={(event) => setSourceReference(event.target.value)} placeholder="Ex. Circulaire n°… ou décision du conseil du …" /></div>
          <div className="flex flex-col gap-3 sm:col-span-2">
            <div><h3 className="text-sm font-medium">Coefficients par période active</h3><p className="text-xs text-muted-foreground">Saisissez la valeur retenue par l’établissement. Zéro signifie que la période ne contribue pas à ce barème.</p></div>
            {terminalPeriods.length ? <div className="grid gap-3 sm:grid-cols-2">{terminalPeriods.map((period) => {
              const parent = activePeriods.find((candidate) => candidate.id === period.parentId)
              const label = parent ? `${parent.label} › ${period.label}` : period.label
              return <div key={period.id} className="flex items-center justify-between gap-3 rounded-lg border p-3"><Label htmlFor={`coefficient-${period.id}`} className="min-w-0">{label}</Label><Input id={`coefficient-${period.id}`} type="number" min="0" step="0.01" className="w-28 text-right" value={coefficients[period.id] ?? ''} disabled={!can('settings.manage') || pending} onChange={(event) => setCoefficients((current) => ({ ...current, [period.id]: event.target.value }))} placeholder="Coefficient" /></div>
            })}</div> : <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Aucune période active n’est configurée pour cette année. Configurez d’abord son calendrier scolaire.</p>}
          </div>
          {can('settings.manage') ? <div className="flex justify-end sm:col-span-2"><Button disabled={!valid || pending || periods.isLoading} onClick={save}>{pending ? 'Enregistrement…' : scheme.data ? 'Enregistrer une nouvelle version' : 'Enregistrer le barème'}</Button></div> : <p className="text-sm text-muted-foreground sm:col-span-2">Vous pouvez consulter le barème. La permission de gestion des paramètres est nécessaire pour le modifier.</p>}
          {preview.data?.scheme && <div className="sm:col-span-2"><h3 className="mb-2 text-sm font-medium">Aperçu des moyennes par cours</h3><p className="mb-3 text-xs text-muted-foreground">Dans chaque période, Botangi divise le total des notes par le total des maxima puis ramène le résultat au barème. La moyenne pondérée utilise les coefficients configurés; les périodes sans note validée sont exclues et l’aperçu est marqué provisoire.</p>{preview.data.results.length ? <DataTable data={preview.data.results} columns={resultColumns} getRowId={(row) => row.id} exportName="apercu-bulletins" /> : <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Aucun cours actif n’est disponible pour calculer les moyennes de cette classe.</p>}</div>}
          {preview.error ? <div className="sm:col-span-2"><ErrorState error={preview.error} onRetry={preview.mutate} /></div> : preview.isLoading ? <div className="sm:col-span-2"><LoadingBlock /></div> : preview.data?.records.length ? <div className="sm:col-span-2"><DataTable data={preview.data.records} columns={previewColumns} getRowId={(row) => row.id} exportName="notes-validees" /></div> : preview.data ? <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground sm:col-span-2">Aucune évaluation validée ne contient encore de note pour cette classe.</p> : null}
          {preview.data && !preview.data.scheme && <p className="text-sm text-amber-700 dark:text-amber-300 sm:col-span-2">Les notes sont consultables, mais aucun barème actif n’est enregistré pour cette année. Les moyennes ne seront pas calculées.</p>}
        </div>
      ) : <p className="text-sm text-muted-foreground">Aucune année scolaire n’est configurée pour cet établissement.</p>}
      <p className="border-t pt-4 text-xs text-muted-foreground">Cette étape enregistre et versionne les paramètres. Le calcul officiel des moyennes, rangs et décisions de passage sera branché ensuite sur les règles validées.</p>
    </div>
  </Section>
}
