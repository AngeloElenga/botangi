'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { LogIn, LogOut } from 'lucide-react'
import { PageHeader } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { StatCard, StatGrid } from '@/components/common/stat-card'
import { Status } from '@/components/common/status-badge'
import { DataTable, type Column } from '@/components/tables/data-table'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { attendanceService, type StaffPresenceRow, type StaffRow } from '@/features/attendance/service'
import { useAction, useSchool } from '@/lib/hooks/use-school'
import { formatLongDate } from '@/lib/utils/format'
import type { StaffPresenceStatus } from '@/types/domain'

const nowTime = () => new Date().toTimeString().slice(0, 5)

export default function StaffPage() {
  const { schoolId, actor, can } = useSchool()
  const date = attendanceService.today()
  const presence = useSWR(schoolId ? ['staff-presence', schoolId, date] : null, () => attendanceService.staffPresence(schoolId, date))
  const staff = useSWR(schoolId ? ['staff', schoolId] : null, () => attendanceService.staff(schoolId))
  const { exec, pending } = useAction()
  const [editing, setEditing] = useState<StaffPresenceRow | null>(null)
  const rows = presence.data ?? []
  const editable = can('staff.presence')

  const presenceCols: Column<StaffPresenceRow>[] = [
    { id: 'name', header: 'Membre du personnel', value: (r) => r.staffName, sortable: true, cell: (r) => <div className="flex flex-col"><span className="font-medium">{r.staffName}</span><span className="text-xs text-muted-foreground">{r.functionLabel}</span></div> },
    { id: 'sched', header: 'Prise de service', value: (r) => r.scheduledStart, hideOnMobile: true, cell: (r) => <span className="font-mono text-sm">{r.scheduledStart}</span> },
    { id: 'arr', header: 'Arrivée', value: (r) => r.arrival ?? '', sortable: true, cell: (r) => <span className="font-mono text-sm">{r.arrival ?? '—'}</span> },
    { id: 'dep', header: 'Départ', value: (r) => r.departure ?? '', cell: (r) => <span className="font-mono text-sm">{r.departure ?? '—'}</span> },
    { id: 'status', header: 'Statut', value: (r) => r.status, cell: (r) => <Status value={r.status} /> },
    ...(editable ? [{ id: 'actions', header: '', value: () => '', cell: (r: StaffPresenceRow) => (
      <div className="flex justify-end gap-1">
        {!r.arrival && r.status !== 'conge' && r.status !== 'permission' && <Button size="sm" variant="outline" disabled={pending} onClick={() => exec(() => attendanceService.checkIn(schoolId, r.staffId, date, nowTime(), actor), { success: 'Arrivée enregistrée.', revalidate: ['staff-presence', 'metrics'] })}><LogIn />Arrivée</Button>}
        {r.arrival && !r.departure && <Button size="sm" variant="outline" disabled={pending} onClick={() => exec(() => attendanceService.checkOut(schoolId, r.staffId, date, nowTime(), actor), { success: 'Départ enregistré.', revalidate: ['staff-presence'] })}><LogOut />Départ</Button>}
        <Button size="sm" variant="ghost" onClick={() => setEditing(r)}>Statut</Button>
      </div>
    ) }] : []),
  ]

  const staffCols: Column<StaffRow>[] = [
    { id: 'mat', header: 'Matricule', value: (r) => r.matricule, sortable: true, cell: (r) => <span className="font-mono text-xs">{r.matricule}</span> },
    { id: 'name', header: 'Nom', value: (r) => `${r.lastName} ${r.firstName}`, sortable: true, cell: (r) => <span className="font-medium">{r.lastName} {r.firstName}</span> },
    { id: 'fn', header: 'Fonction', value: (r) => r.functionLabel, sortable: true, cell: (r) => r.functionLabel },
    { id: 'phone', header: 'Téléphone', value: (r) => r.phone, hideOnMobile: true, cell: (r) => <span className="font-mono text-sm">{r.phone}</span> },
    { id: 'status', header: 'Statut', value: (r) => r.status, cell: (r) => <Status value={r.status} /> },
  ]

  return (
    <RequirePermission permission="staff.view">
      <PageHeader title="Présence du personnel" description={`Présence physique dans l'établissement — ${formatLongDate(date)}. Enseignants et personnel administratif, technique ou d'appui.`} />
      <StatGrid>
        <StatCard label="Présents" value={rows.filter((r) => r.status === 'present').length} tone="success" />
        <StatCard label="En retard" value={rows.filter((r) => r.status === 'retard').length} tone="warning" />
        <StatCard label="Absents" value={rows.filter((r) => r.status === 'absent').length} tone="danger" />
        <StatCard label="Congé / permission" value={rows.filter((r) => r.status === 'conge' || r.status === 'permission').length} tone="info" />
      </StatGrid>
      <Tabs defaultValue="today">
        <TabsList><TabsTrigger value="today">Pointage du jour</TabsTrigger><TabsTrigger value="directory">Annuaire du personnel</TabsTrigger></TabsList>
        <TabsContent value="today"><DataTable data={presence.data} isLoading={presence.isLoading} error={presence.error} onRetry={presence.mutate} columns={presenceCols} getRowId={(r) => r.staffId} exportName="presence-personnel" printable /></TabsContent>
        <TabsContent value="directory"><DataTable data={staff.data} isLoading={staff.isLoading} error={staff.error} columns={staffCols} getRowId={(r) => r.id} exportName="personnel" /></TabsContent>
      </Tabs>
      {editing && <StatusDialog row={editing} date={date} onClose={() => setEditing(null)} />}
    </RequirePermission>
  )
}

function StatusDialog({ row, date, onClose }: { row: StaffPresenceRow; date: string; onClose: () => void }) {
  const { schoolId, actor } = useSchool()
  const { exec, pending } = useAction()
  const [status, setStatus] = useState<StaffPresenceStatus>(row.status)
  const [reason, setReason] = useState(row.reason ?? '')
  const submit = async () => {
    const ok = await exec(() => attendanceService.setStaffStatus(schoolId, row.staffId, date, status, reason, actor), { success: 'Statut mis à jour.', revalidate: ['staff-presence', 'metrics', 'attendance'] })
    if (ok !== undefined) onClose()
  }
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) onClose() }}>
      <DialogContent>
        <DialogHeader><DialogTitle>{row.staffName}</DialogTitle><DialogDescription>Absence, retard, congé ou permission. Le motif est conservé.</DialogDescription></DialogHeader>
        <div className="flex flex-col gap-2"><Label>Statut</Label>
          <Select value={status} onValueChange={(v) => setStatus(v as StaffPresenceStatus)}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="present">Présent</SelectItem><SelectItem value="retard">Retard</SelectItem><SelectItem value="absent">Absent</SelectItem><SelectItem value="permission">Permission</SelectItem><SelectItem value="conge">Congé</SelectItem></SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-2"><Label htmlFor="sp-reason">Motif</Label><Textarea id="sp-reason" value={reason} onChange={(e) => setReason(e.target.value)} /></div>
        <DialogFooter><Button variant="outline" disabled={pending} onClick={onClose}>Annuler</Button><Button disabled={pending} onClick={submit}>Enregistrer</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
