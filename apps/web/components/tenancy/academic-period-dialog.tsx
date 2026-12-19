'use client'

import { useEffect, useState } from 'react'
import useSWR from 'swr'
import { Status } from '@/components/common/status-badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { pedagogyService } from '@/features/pedagogy/service'
import { tenancyService } from '@/features/tenancy/service'
import { useAction } from '@/lib/hooks/use-school'

export function AcademicPeriodDialog({ establishmentId, onOpenChange }: { establishmentId: string; onOpenChange: (open: boolean) => void }) {
  const years = useSWR(['school-years', establishmentId], () => tenancyService.schoolYears(establishmentId))
  const [schoolYearId, setSchoolYearId] = useState('')
  const [label, setLabel] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const periods = useSWR(
    schoolYearId ? ['periods', establishmentId, schoolYearId] : null,
    () => pedagogyService.periods(establishmentId, schoolYearId),
  )
  const { exec, pending } = useAction()

  useEffect(() => {
    if (!years.data?.length || schoolYearId) return
    setSchoolYearId(years.data.find((year) => year.isCurrent)?.id ?? years.data[0].id)
  }, [years.data, schoolYearId])

  const nextPosition = Math.max(0, ...(periods.data ?? []).map((period) => period.order)) + 1
  const selectedYear = years.data?.find((year) => year.id === schoolYearId)
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!schoolYearId || !label.trim() || !startDate || !endDate) return

    const created = await exec(
      () => pedagogyService.createAcademicPeriod(establishmentId, schoolYearId, { label: label.trim(), position: nextPosition, startDate, endDate }),
      { success: 'Période ajoutée à l’année scolaire.', revalidate: ['periods'] },
    )
    if (created) {
      setLabel('')
      setStartDate('')
      setEndDate('')
    }
  }

  const saveDates = async (event: React.FormEvent<HTMLFormElement>, periodId: string) => {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const nextStartDate = String(fields.get('start_date') ?? '')
    const nextEndDate = String(fields.get('end_date') ?? '')
    const saved = await exec(
      () => pedagogyService.updateAcademicPeriod(establishmentId, periodId, { startDate: nextStartDate, endDate: nextEndDate }),
      { success: 'Dates de la période mises à jour.', revalidate: ['periods'] },
    )
    if (saved) await periods.mutate()
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) onOpenChange(false) }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Périodes scolaires</DialogTitle>
          <DialogDescription>
            Définissez les périodes de l’année et leurs dates. Botangi avertira l’établissement trois jours avant la clôture, puis clôturera automatiquement à la date de fin. Vous pouvez aussi clôturer une période manuellement.
          </DialogDescription>
        </DialogHeader>

        {years.error ? (
          <div className="rounded-lg border border-destructive/40 p-4 text-sm">
            <p>Impossible de charger les années scolaires.</p>
            <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => void years.mutate()}>Réessayer</Button>
          </div>
        ) : years.isLoading ? (
          <p className="text-sm text-muted-foreground">Chargement des années scolaires…</p>
        ) : !years.data?.length ? (
          <p className="rounded-lg border p-4 text-sm text-muted-foreground">Créez d’abord une année scolaire dans « Années et structure pédagogique ».</p>
        ) : (
          <>
            <div className="flex flex-col gap-2">
              <Label>Année scolaire</Label>
              <Select value={schoolYearId} onValueChange={(value) => setSchoolYearId(value ?? '')}>
                <SelectTrigger className="w-full"><SelectValue placeholder="Choisir une année…" /></SelectTrigger>
                <SelectContent>
                  {years.data.map((year) => <SelectItem key={year.id} value={year.id}>{year.label}{year.isCurrent ? ' · Active' : ''}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <form onSubmit={submit} className="grid gap-3 rounded-lg border p-3 sm:grid-cols-2">
              <div className="flex flex-col gap-2 sm:col-span-2">
                <Label htmlFor="academic-period-label">Nom de la période</Label>
                <Input id="academic-period-label" required maxLength={64} value={label} placeholder="Ex. Premier semestre, Période 1…" onChange={(event) => setLabel(event.target.value)} />
                <p className="text-xs text-muted-foreground">Ordre d’affichage : {nextPosition}</p>
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="academic-period-start">Date de début</Label>
                <Input id="academic-period-start" type="date" required min={selectedYear?.startDate ?? undefined} max={selectedYear?.endDate ?? undefined} value={startDate} onChange={(event) => setStartDate(event.target.value)} />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="academic-period-end">Date de fin</Label>
                <Input id="academic-period-end" type="date" required min={startDate || selectedYear?.startDate || undefined} max={selectedYear?.endDate ?? undefined} value={endDate} onChange={(event) => setEndDate(event.target.value)} />
              </div>
              <div className="flex justify-end sm:col-span-2">
                <Button type="submit" disabled={pending || !schoolYearId || !label.trim() || !startDate || !endDate || periods.isLoading || !!periods.error}>{pending ? 'Ajout…' : 'Ajouter la période'}</Button>
              </div>
            </form>

            <section className="flex flex-col gap-2" aria-label="Périodes enregistrées">
              <h3 className="text-sm font-medium">Périodes de l’année</h3>
              {periods.error ? (
                <div className="rounded-lg border border-destructive/40 p-3 text-sm">
                  <p>Impossible de charger les périodes.</p>
                  <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => void periods.mutate()}>Réessayer</Button>
                </div>
              ) : periods.isLoading ? (
                <p className="text-sm text-muted-foreground">Chargement des périodes…</p>
              ) : !periods.data?.length ? (
                <p className="rounded-lg border p-3 text-sm text-muted-foreground">Aucune période n’est encore définie pour cette année.</p>
              ) : (
                <ul className="divide-y rounded-lg border">
                  {periods.data.map((period) => (
                    <li key={period.id} className="flex flex-col gap-3 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="w-7 shrink-0 text-center font-mono text-xs text-muted-foreground">{period.order}</span>
                          <span className="break-words text-sm font-medium">{period.label}</span>
                          <Status value={period.status} />
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={pending}
                          onClick={() => void exec(
                            () => pedagogyService.setAcademicPeriodOpen(establishmentId, period.id, period.status !== 'ouverte'),
                            { success: period.status === 'ouverte' ? 'Période clôturée manuellement.' : 'Période rouverte.', revalidate: ['periods'] },
                          )}
                        >
                          {period.status === 'ouverte' ? 'Clôturer manuellement' : 'Rouvrir'}
                        </Button>
                      </div>
                      <form key={`${period.id}-${period.startDate ?? ''}-${period.endDate ?? ''}`} onSubmit={(event) => void saveDates(event, period.id)} className="grid gap-2 rounded-md bg-muted/30 p-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                        <div className="flex flex-col gap-1">
                          <Label htmlFor={`period-start-${period.id}`} className="text-xs">Début</Label>
                          <Input id={`period-start-${period.id}`} name="start_date" type="date" required min={selectedYear?.startDate ?? undefined} max={selectedYear?.endDate ?? undefined} defaultValue={period.startDate ?? ''} className="h-9" />
                        </div>
                        <div className="flex flex-col gap-1">
                          <Label htmlFor={`period-end-${period.id}`} className="text-xs">Fin</Label>
                          <Input id={`period-end-${period.id}`} name="end_date" type="date" required min={selectedYear?.startDate ?? undefined} max={selectedYear?.endDate ?? undefined} defaultValue={period.endDate ?? ''} className="h-9" />
                        </div>
                        <Button type="submit" size="sm" variant="outline" disabled={pending}>{pending ? 'Enregistrement…' : 'Enregistrer les dates'}</Button>
                      </form>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>Fermer</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
