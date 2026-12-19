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
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!schoolYearId || !label.trim()) return

    const created = await exec(
      () => pedagogyService.createAcademicPeriod(establishmentId, schoolYearId, { label: label.trim(), position: nextPosition }),
      { success: 'Période ajoutée à l’année scolaire.', revalidate: ['periods'] },
    )
    if (created) setLabel('')
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) onOpenChange(false) }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Périodes scolaires</DialogTitle>
          <DialogDescription>
            Définissez les périodes utilisées par cet établissement pour l’année choisie. Les libellés et le nombre de périodes restent configurables.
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

            <form onSubmit={submit} className="grid gap-3 rounded-lg border p-3 sm:grid-cols-[1fr_auto] sm:items-end">
              <div className="flex flex-col gap-2">
                <Label htmlFor="academic-period-label">Nom de la période</Label>
                <Input id="academic-period-label" required maxLength={64} value={label} placeholder="Ex. Premier semestre, Période 1…" onChange={(event) => setLabel(event.target.value)} />
                <p className="text-xs text-muted-foreground">Ordre d’affichage : {nextPosition}</p>
              </div>
              <Button type="submit" disabled={pending || !schoolYearId || !label.trim() || periods.isLoading || !!periods.error}>{pending ? 'Ajout…' : 'Ajouter la période'}</Button>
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
                    <li key={period.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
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
                          { success: period.status === 'ouverte' ? 'Période clôturée.' : 'Période rouverte.', revalidate: ['periods'] },
                        )}
                      >
                        {period.status === 'ouverte' ? 'Clôturer' : 'Rouvrir'}
                      </Button>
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
