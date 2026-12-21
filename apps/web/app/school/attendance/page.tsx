'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import useSWR from 'swr'
import { Check, ClipboardCheck, LogIn, LogOut } from 'lucide-react'
import { PageHeader, Section } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { Status } from '@/components/common/status-badge'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/common/states'
import { DataTable, type Column } from '@/components/tables/data-table'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { attendanceService, type JustificationRow, type RollEntry, type StaffPresenceRow } from '@/features/attendance/service'
import { useAction, useSchool } from '@/lib/hooks/use-school'
import { formatDate, formatLongDate } from '@/lib/utils/format'
import type { StudentAttendanceStatus } from '@/types/domain'

const OPTIONS: { value: StudentAttendanceStatus; label: string }[] = [
  { value: 'present', label: 'P' },
  { value: 'retard', label: 'R' },
  { value: 'absent', label: 'A' },
  { value: 'depart_anticipe', label: 'D' },
]

export default function AttendancePage() {
  const { schoolId, can } = useSchool()
  const days = attendanceService.schoolDays()
  const [date, setDate] = useState(attendanceService.today())
  const [classId, setClassId] = useState<string | null>(null)
  const summary = useSWR(schoolId ? ['attendance-summary', schoolId, date] : null, () => attendanceService.classSummary(schoolId, date))
  const classGroups = useMemo(() => {
    const groups = new Map<string, typeof summary.data>()
    for (const classroom of summary.data ?? []) {
      const label = classroom.groupLabel ?? 'Autres classes'
      groups.set(label, [...(groups.get(label) ?? []), classroom])
    }
    return [...groups.entries()]
  }, [summary.data])

  return (
    <RequirePermission permission="attendance.view">
      <PageHeader
        title="Présences des élèves"
        description="Appel journalier par classe. Une saisie peut être corrigée ; chaque modification est tracée."
        actions={
          <Select value={date} onValueChange={(d) => { setDate(d); setClassId(null) }}>
            <SelectTrigger className="w-56" aria-label="Date"><SelectValue /></SelectTrigger>
            <SelectContent>{[...days].reverse().map((d) => <SelectItem key={d} value={d}>{formatLongDate(d)}</SelectItem>)}</SelectContent>
          </Select>
        }
      />
      <Tabs defaultValue="roll" className="min-w-0">
        <div className="w-full min-w-0 overflow-x-auto">
          <TabsList className="w-max min-w-full justify-start gap-1">
            <TabsTrigger className="shrink-0" value="roll">Appel élèves</TabsTrigger>
            {can('staff.view') && <TabsTrigger className="shrink-0" value="staff">Personnel</TabsTrigger>}
            <TabsTrigger className="shrink-0" value="justifications">Justificatifs</TabsTrigger>
            <TabsTrigger className="shrink-0" value="alerts">Absences répétées</TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="roll" className="flex flex-col gap-6">
          {summary.error ? <ErrorState error={summary.error} onRetry={summary.mutate} /> : !summary.data ? <LoadingBlock /> : summary.data.length === 0 ? (
            <EmptyState icon={ClipboardCheck} title="Aucune classe pour l’année active" description="Créez une classe dans l’établissement pour pouvoir enregistrer l’appel des élèves." />
          ) : (
            <div className="flex flex-col gap-5">
              {classGroups.map(([groupLabel, groupClasses]) => (
                <section key={groupLabel} className="flex min-w-0 flex-col gap-3">
                  <h2 className="text-sm font-semibold text-muted-foreground">{groupLabel}</h2>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {groupClasses?.map((c) => (
                      <button key={c.classId} type="button" onClick={() => setClassId(c.classId)} aria-pressed={classId === c.classId}
                        className="flex min-w-0 flex-col gap-2 rounded-lg border bg-card p-4 text-left transition-colors hover:border-primary aria-pressed:border-primary aria-pressed:ring-2 aria-pressed:ring-primary/20">
                        <div className="flex items-center justify-between gap-2"><span className="min-w-0 break-words font-medium">{c.className}</span>{c.done ? <Check className="size-4 shrink-0 text-success" aria-label="Appel fait" /> : <span className="shrink-0 text-xs text-warning-foreground">À faire</span>}</div>
                        <span className="font-mono text-xs text-muted-foreground">{c.done ? `${c.present} P · ${c.late} R · ${c.absent} A / ${c.total}` : `${c.total} élève${c.total === 1 ? '' : 's'}`}</span>
                      </button>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
          {summary.data && summary.data.length > 0 && (classId ? <RollSheet key={`${classId}-${date}`} classId={classId} date={date} editable={can('attendance.take')} /> : <EmptyState icon={ClipboardCheck} title="Sélectionnez une classe" description="Choisissez une classe pour faire ou consulter l'appel du jour." />)}
        </TabsContent>
        {can('staff.view') && <TabsContent value="staff"><StaffPresenceTab date={date} editable={can('staff.presence')} /></TabsContent>}
        <TabsContent value="justifications"><Justifications /></TabsContent>
        <TabsContent value="alerts"><Alerts /></TabsContent>
      </Tabs>
    </RequirePermission>
  )
}

function RollSheet({ classId, date, editable }: { classId: string; date: string; editable: boolean }) {
  const { schoolId, actor } = useSchool()
  const { data, error, mutate } = useSWR(['attendance-roll', schoolId, classId, date], () => attendanceService.roll(schoolId, classId, date))
  const [entries, setEntries] = useState<RollEntry[]>([])
  const { exec, pending } = useAction()
  useEffect(() => { if (data) setEntries(data) }, [data])

  if (error) return <ErrorState error={error} onRetry={mutate} />
  if (!data) return <LoadingBlock />
  const setAll = (s: StudentAttendanceStatus) => setEntries(entries.map((e) => ({ ...e, status: s, reason: s === 'absent' ? e.reason : undefined })))
  const missing = entries.filter((e) => !e.status).length
  const save = () => exec(() => attendanceService.saveRoll(schoolId, classId, date, entries.map((e) => ({ studentId: e.studentId, status: e.status!, reason: e.status === 'absent' ? e.reason?.trim() : undefined })), actor), { success: 'Appel enregistré.', revalidate: ['attendance', 'metrics'] })

  return (
    <Section
      title={`Appel du ${formatDate(date)}`}
      description="P = présent · R = retard · A = absent · D = départ anticipé"
      actions={editable && <Button variant="outline" size="sm" disabled={pending} onClick={() => setAll('present')}>Tous présents</Button>}
    >
      <ul className="flex flex-col divide-y">
        {entries.map((e, i) => (
          <li key={e.studentId} className="flex flex-wrap items-center justify-between gap-3 py-2">
            <div className="flex min-w-0 flex-1 flex-col"><span className="truncate text-sm font-medium">{e.name}</span><span className="font-mono text-xs text-muted-foreground">{e.matricule}</span>
              {editable && e.status === 'absent' && <Input value={e.reason ?? ''} onChange={(event) => setEntries(entries.map((entry, index) => index === i ? { ...entry, reason: event.target.value } : entry))} maxLength={1000} placeholder="Motif communiqué (facultatif)" aria-label={`Motif d’absence de ${e.name}`} className="mt-2 max-w-md" />}
            </div>
            <ToggleGroup variant="outline" size="sm" value={e.status ? [e.status] : []} disabled={!editable || pending}
              onValueChange={(v: string[]) => v[0] && setEntries(entries.map((x, j) => (j === i ? { ...x, status: v[0] as StudentAttendanceStatus, reason: v[0] === 'absent' ? x.reason : undefined } : x)))} aria-label={`Statut de ${e.name}`}>
              {OPTIONS.map((o) => <ToggleGroupItem key={o.value} value={o.value} aria-label={o.value} className="w-9 font-mono data-[pressed]:bg-primary data-[pressed]:text-primary-foreground">{o.label}</ToggleGroupItem>)}
            </ToggleGroup>
          </li>
        ))}
      </ul>
      {editable && (
        <div className="flex flex-wrap items-center justify-end gap-3 border-t pt-4">
          {missing > 0 && <span className="text-sm text-muted-foreground">{missing} élève(s) sans statut</span>}
          <Button disabled={missing > 0 || pending} onClick={save}>Enregistrer l&apos;appel</Button>
        </div>
      )}
    </Section>
  )
}

function StaffPresenceTab({ date, editable }: { date: string; editable: boolean }) {
  const { schoolId, actor } = useSchool()
  const { data, error, isLoading, mutate } = useSWR(['staff-presence', schoolId, date], () => attendanceService.staffPresence(schoolId, date))
  const { exec, pending } = useAction()
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const rows = data ?? []
  const columns: Column<StaffPresenceRow>[] = [
    { id: 'staff', header: 'Agent', value: (row) => row.staffName, sortable: true, cell: (row) => <div className="flex flex-col"><span className="font-medium">{row.staffName}</span><span className="text-xs text-muted-foreground">{row.functionLabel}</span></div> },
    { id: 'schedule', header: 'Début habituel', value: (row) => row.scheduledStart, cell: (row) => <span className="font-mono">{row.scheduledStart || '—'}</span> },
    { id: 'arrival', header: 'Arrivée', value: (row) => row.arrival ?? '', cell: (row) => <span className="font-mono">{row.arrival ?? '—'}</span> },
    { id: 'departure', header: 'Départ', value: (row) => row.departure ?? '', cell: (row) => <span className="font-mono">{row.departure ?? '—'}</span> },
    { id: 'status', header: 'Statut', value: (row) => row.status, cell: (row) => <Status value={row.status} /> },
    { id: 'actions', header: 'Actions', cell: (row) => !editable || row.status === 'conge' ? <span className="text-xs text-muted-foreground">—</span> : (
      <div className="flex min-w-48 flex-col items-start gap-2">
        {!row.arrival ? (
          <Button size="sm" variant="outline" disabled={pending} onClick={() => exec(() => attendanceService.checkIn(schoolId, row.staffId, date, new Date().toTimeString().slice(0, 5), actor), { success: 'Arrivée enregistrée.', revalidate: ['staff-presence', 'metrics'] })}>
            <LogIn />Pointer l’arrivée
          </Button>
        ) : !row.departure ? (
          <Button size="sm" variant="outline" disabled={pending} onClick={() => exec(() => attendanceService.checkOut(schoolId, row.staffId, date, new Date().toTimeString().slice(0, 5), actor), { success: 'Départ enregistré.', revalidate: ['staff-presence', 'metrics'] })}>
            <LogOut />Pointer le départ
          </Button>
        ) : <span className="text-xs text-muted-foreground">Journée clôturée</span>}
        {!row.arrival && (
          <Select value={row.status === 'absent' || row.status === 'permission' ? row.status : undefined} onValueChange={(status) => exec(() => attendanceService.setStaffStatus(schoolId, row.staffId, date, status as 'absent' | 'permission' | 'conge', '', actor), { success: 'Statut enregistré.', revalidate: ['staff-presence', 'attendance', 'metrics'] })}>
            <SelectTrigger size="sm" className="w-44" aria-label={`Déclarer la présence de ${row.staffName}`} disabled={pending}><SelectValue placeholder="Déclarer une absence…" /></SelectTrigger>
            <SelectContent><SelectItem value="absent">Absent</SelectItem><SelectItem value="permission">Permission</SelectItem><SelectItem value="conge">En congé</SelectItem></SelectContent>
          </Select>
        )}
        {row.status === 'absent' && (
          <div className="flex w-full gap-2">
            <Input value={reasons[row.staffId] ?? row.reason ?? ''} onChange={(event) => setReasons({ ...reasons, [row.staffId]: event.target.value })} maxLength={1000} placeholder="Motif facultatif" aria-label={`Motif d’absence de ${row.staffName}`} className="h-8 min-w-0" />
            <Button size="sm" variant="outline" disabled={pending || !(reasons[row.staffId] ?? row.reason ?? '').trim()} onClick={() => exec(() => attendanceService.setStaffStatus(schoolId, row.staffId, date, 'absent', (reasons[row.staffId] ?? row.reason ?? '').trim(), actor), { success: 'Motif transmis pour validation.', revalidate: ['staff-presence', 'attendance', 'metrics'] })}>Motif</Button>
          </div>
        )}
      </div>
    ) },
  ]

  return <DataTable data={data} isLoading={isLoading} error={error} onRetry={mutate} columns={columns} getRowId={(row) => row.id} exportName="presence-personnel" printable searchPlaceholder="Nom, fonction…" emptyDescription="Aucun agent à pointer pour cette date." />
}

function Justifications() {
  const { schoolId, actor, can } = useSchool()
  const { data, error, isLoading, mutate } = useSWR(['attendance-justifications', schoolId], () => attendanceService.justifications(schoolId))
  const { exec, pending } = useAction()
  const review = (r: JustificationRow, decision: 'acceptee' | 'rejetee') =>
    exec(() => attendanceService.reviewJustification(schoolId, r.id, r.kind, decision, actor), { success: decision === 'acceptee' ? 'Justificatif accepté.' : 'Justificatif rejeté.', revalidate: ['attendance', 'metrics'] })
  const columns: Column<JustificationRow>[] = [
    { id: 'date', header: 'Date', value: (r) => r.date, sortable: true, cell: (r) => formatDate(r.date) },
    { id: 'person', header: 'Personne', value: (r) => r.personName, sortable: true, cell: (r) => <div className="flex flex-col"><span className="font-medium">{r.personName}</span><span className="text-xs text-muted-foreground">{r.kind === 'eleve' ? 'Élève' : 'Personnel'} · {r.context}</span></div> },
    { id: 'status', header: 'Absence', value: (r) => r.status, cell: (r) => <Status value={r.status} /> },
    { id: 'reason', header: 'Motif', value: (r) => r.reason ?? '', hideOnMobile: true, cell: (r) => <span className="text-muted-foreground">{r.reason ?? '—'}{r.attachmentName && <span className="ml-1 font-mono text-xs">({r.attachmentName})</span>}</span> },
    { id: 'j', header: 'Décision', value: (r) => r.justification, cell: (r) => r.justification === 'en_attente' && can('attendance.take') ? (
      <div className="flex gap-1"><Button size="sm" variant="outline" disabled={pending} onClick={() => review(r, 'acceptee')}>Accepter</Button><Button size="sm" variant="ghost" disabled={pending} onClick={() => review(r, 'rejetee')}>Rejeter</Button></div>
    ) : <Status value={r.justification} /> },
  ]
  return <DataTable data={data} isLoading={isLoading} error={error} onRetry={mutate} columns={columns} getRowId={(r) => `${r.kind}-${r.id}`} exportName="justificatifs" />
}

function Alerts() {
  const { schoolId } = useSchool()
  const [threshold, setThreshold] = useState(3)
  const { data, error, isLoading, mutate } = useSWR(['attendance-alerts', schoolId, threshold], () => attendanceService.alerts(schoolId, threshold))
  type Row = NonNullable<typeof data>[number]
  const columns: Column<Row>[] = [
    { id: 'name', header: 'Élève', value: (r) => r.name, sortable: true, cell: (r) => <Link href={`/school/students/${r.studentId}`} className="font-medium hover:text-primary hover:underline">{r.name}</Link> },
    { id: 'class', header: 'Classe', value: (r) => r.className, sortable: true, cell: (r) => r.className },
    { id: 'abs', header: 'Absences', align: 'right', value: (r) => r.absences, sortable: true, cell: (r) => <span className="font-mono font-semibold text-destructive">{r.absences}</span> },
    { id: 'late', header: 'Retards', align: 'right', value: (r) => r.lates, sortable: true, cell: (r) => <span className="font-mono">{r.lates}</span> },
  ]
  return (
    <DataTable data={data} isLoading={isLoading} error={error} onRetry={mutate} columns={columns} getRowId={(r) => r.studentId} exportName="absences-repetees"
      toolbar={<label className="flex items-center gap-2 text-sm">Seuil<Input type="number" min={1} max={20} value={threshold} onChange={(e) => setThreshold(Math.max(1, Number(e.target.value) || 1))} className="h-8 w-16" /></label>} />
  )
}
