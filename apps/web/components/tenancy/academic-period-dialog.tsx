'use client'

import { useEffect, useState } from 'react'
import useSWR from 'swr'
import { toast } from 'sonner'
import { Status } from '@/components/common/status-badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { pedagogyService } from '@/features/pedagogy/service'
import { tenancyService } from '@/features/tenancy/service'
import { useAction } from '@/lib/hooks/use-school'
import type { AcademicPeriodType, AcademicRegime, Period } from '@/types/domain'

const ROOT = '__root__'
const TYPE_LABEL: Record<AcademicPeriodType, string> = {
  SEMESTRE: 'Semestre',
  PERIODE: 'Période',
  EXAMEN: 'Examen',
  TRIMESTRE: 'Trimestre',
}

export function AcademicPeriodDialog({ establishmentId, onOpenChange }: { establishmentId: string; onOpenChange: (open: boolean) => void }) {
  const years = useSWR(['school-years', establishmentId], () => tenancyService.schoolYears(establishmentId))
  const [schoolYearId, setSchoolYearId] = useState('')
  const [regime, setRegime] = useState<AcademicRegime>('semestriel')
  const [label, setLabel] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [manualType, setManualType] = useState<AcademicPeriodType>('PERIODE')
  const [parentId, setParentId] = useState(ROOT)
  const periods = useSWR(
    schoolYearId ? ['periods', establishmentId, schoolYearId] : null,
    () => pedagogyService.periods(establishmentId, schoolYearId),
  )
  const { exec, pending } = useAction()
  const selectedYear = years.data?.find((year) => year.id === schoolYearId)
  const allRows = periods.data ?? []
  const activeRows = allRows.filter((period) => period.isActive !== false)
  const rows = activeRows
  const nextPosition = Math.max(0, ...allRows.map((period) => period.order)) + 1
  const possibleParents = activeRows.filter((period) => period.type === 'SEMESTRE')

  useEffect(() => {
    if (schoolYearId || !years.data?.length) return
    const year = years.data.find((item) => item.isCurrent) ?? years.data[0]
    setSchoolYearId(year.id)
    setRegime(year.academicRegime ?? 'semestriel')
  }, [schoolYearId, years.data])

  const selectYear = (yearId: string) => {
    const year = years.data?.find((item) => item.id === yearId)
    setSchoolYearId(yearId)
    setRegime(year?.academicRegime ?? 'semestriel')
    setParentId(ROOT)
    setLabel('')
    setStartDate('')
    setEndDate('')
  }

  const generateStandard = async () => {
    if (!schoolYearId) return
    const result = await exec(
      () => pedagogyService.generateStandardAcademicPeriods(establishmentId, schoolYearId, regime),
      { revalidate: ['periods', 'school-years'] },
    )
    if (!result) return
    const changed = result.createdCount > 0
      ? `${result.createdCount} élément(s) ajouté(s) au calendrier.`
      : 'Le calendrier standard est déjà à jour.'
    const archived = result.archivedCount > 0 ? ` ${result.archivedCount} ancienne(s) période(s) archivée(s).` : ''
    toast.success(`${changed}${archived}`)
    await Promise.all([periods.mutate(), years.mutate()])
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!schoolYearId || !label.trim() || !startDate || !endDate) return
    const parent = rows.find((period) => period.id === parentId)
    const rangeStart = parent?.startDate ?? selectedYear?.startDate
    const rangeEnd = parent?.endDate ?? selectedYear?.endDate
    if (endDate < startDate) return toast.error('La date de fin doit être égale ou postérieure à la date de début.')
    if ((rangeStart && startDate < rangeStart) || (rangeEnd && endDate > rangeEnd)) {
      return toast.error(parent ? 'Les dates doivent rester dans celles du semestre parent.' : 'Les dates doivent rester dans celles de l’année scolaire.')
    }

    const created = await exec(
      () => pedagogyService.createAcademicPeriod(establishmentId, schoolYearId, {
        label: label.trim(),
        position: nextPosition,
        startDate,
        endDate,
        parentId: parentId === ROOT ? null : parentId,
        type: manualType,
      }),
      { success: 'Période ajoutée à l’année scolaire.', revalidate: ['periods'] },
    )
    if (created) {
      setLabel('')
      setStartDate('')
      setEndDate('')
      await periods.mutate()
    }
  }

  const saveDates = async (event: React.FormEvent<HTMLFormElement>, period: Period) => {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const nextStartDate = String(fields.get('start_date') ?? '')
    const nextEndDate = String(fields.get('end_date') ?? '')
    const parent = rows.find((item) => item.id === period.parentId)
    const rangeStart = parent?.startDate ?? selectedYear?.startDate
    const rangeEnd = parent?.endDate ?? selectedYear?.endDate

    if (!nextStartDate || !nextEndDate || nextEndDate < nextStartDate) {
      toast.error('La date de fin doit être égale ou postérieure à la date de début.')
      return
    }
    if ((rangeStart && nextStartDate < rangeStart) || (rangeEnd && nextEndDate > rangeEnd)) {
      toast.error(parent ? 'Les dates doivent rester dans celles du semestre parent.' : 'Les dates doivent rester dans celles de l’année scolaire.')
      return
    }
    const children = rows.filter((item) => item.parentId === period.id && item.isActive !== false)
    if (children.some((child) => (child.startDate && child.startDate < nextStartDate) || (child.endDate && child.endDate > nextEndDate))) {
      toast.error('Ajustez d’abord les dates des périodes enfants pour qu’elles restent dans le nouveau calendrier du semestre.')
      return
    }

    const saved = await exec(
      () => pedagogyService.updateAcademicPeriod(establishmentId, period.id, { startDate: nextStartDate, endDate: nextEndDate }),
      { success: 'Dates mises à jour.', revalidate: ['periods'] },
    )
    if (saved) await periods.mutate()
  }

  const togglePeriod = (period: Period) => void exec(
    () => pedagogyService.setAcademicPeriodOpen(establishmentId, period.id, period.status !== 'ouverte'),
    { success: period.status === 'ouverte' ? 'Période clôturée manuellement.' : 'Période rouverte.', revalidate: ['periods'] },
  )

  const childrenByParent = new Map<string, Period[]>()
  for (const period of rows) {
    const key = period.parentId ?? ROOT
    childrenByParent.set(key, [...(childrenByParent.get(key) ?? []), period])
  }
  for (const children of childrenByParent.values()) children.sort((left, right) => left.order - right.order || left.label.localeCompare(right.label, 'fr'))

  const renderTree = (parent: string, depth = 0): React.ReactNode => {
    const children = childrenByParent.get(parent) ?? []
    if (!children.length) return null
    return children.map((period) => {
      const isActive = period.isActive !== false
      const enclosingPeriod = rows.find((item) => item.id === period.parentId)
      const minDate = enclosingPeriod?.startDate ?? selectedYear?.startDate ?? undefined
      const maxDate = enclosingPeriod?.endDate ?? selectedYear?.endDate ?? undefined
      const descendants = childrenByParent.get(period.id) ?? []
      return (
        <li key={period.id} className={`flex flex-col gap-3 py-3 ${isActive ? '' : 'opacity-70'}`}>
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground">{TYPE_LABEL[period.type ?? 'PERIODE']}</span>
              <span className="break-words text-sm font-medium">{period.label}</span>
              <Status value={period.status} />
              {!isActive && <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">Ancien calendrier</span>}
            </div>
            {isActive && <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => togglePeriod(period)}>
              {period.status === 'ouverte' ? 'Clôturer manuellement' : 'Rouvrir'}
            </Button>}
          </div>
          <form key={`${period.id}-${period.startDate ?? ''}-${period.endDate ?? ''}`} onSubmit={(event) => void saveDates(event, period)} className="grid min-w-0 gap-2 rounded-md bg-muted/30 p-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end" style={{ marginLeft: depth ? `${Math.min(depth, 3) * 0.5}rem` : undefined }}>
            <div className="flex min-w-0 flex-col gap-1">
              <Label htmlFor={`period-start-${period.id}`} className="text-xs">Début</Label>
              <Input id={`period-start-${period.id}`} name="start_date" type="date" required min={minDate} max={maxDate} defaultValue={period.startDate ?? ''} className="h-9 min-w-0" disabled={!isActive || pending} />
            </div>
            <div className="flex min-w-0 flex-col gap-1">
              <Label htmlFor={`period-end-${period.id}`} className="text-xs">Fin</Label>
              <Input id={`period-end-${period.id}`} name="end_date" type="date" required min={minDate} max={maxDate} defaultValue={period.endDate ?? ''} className="h-9 min-w-0" disabled={!isActive || pending} />
            </div>
            <Button type="submit" size="sm" variant="outline" disabled={!isActive || pending}>{pending ? 'Enregistrement…' : 'Enregistrer'}</Button>
          </form>
          {descendants.length > 0 && <ul className="divide-y border-l pl-3">{renderTree(period.id, depth + 1)}</ul>}
        </li>
      )
    })
  }

  const parentForManual = rows.find((period) => period.id === parentId)
  const manualMin = parentForManual?.startDate ?? selectedYear?.startDate ?? undefined
  const manualMax = parentForManual?.endDate ?? selectedYear?.endDate ?? undefined

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) onOpenChange(false) }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Périodes scolaires</DialogTitle>
          <DialogDescription>
            Botangi peut créer le calendrier semestriel ou trimestriel. Renseignez ensuite les dates des parents et des périodes; une période reste dans les dates de son semestre. L’établissement reçoit un rappel trois jours avant la clôture automatique.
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
            <div className="grid gap-3 rounded-lg border p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-end">
              <div className="flex min-w-0 flex-col gap-2">
                <Label>Année scolaire</Label>
                <Select value={schoolYearId} onValueChange={(value) => selectYear(value ?? '')}>
                  <SelectTrigger className="w-full min-w-0"><SelectValue placeholder="Choisir une année…" /></SelectTrigger>
                  <SelectContent>{years.data.map((year) => <SelectItem key={year.id} value={year.id}>{year.label}{year.isCurrent ? ' · Active' : ''}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="flex min-w-0 flex-col gap-2">
                <Label>Régime du calendrier</Label>
                <Select value={regime} onValueChange={(value) => setRegime((value ?? 'semestriel') as AcademicRegime)}>
                  <SelectTrigger className="w-full min-w-0"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="semestriel">Semestriel · 2 semestres</SelectItem>
                    <SelectItem value="trimestriel">Trimestriel · 3 trimestres</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {selectedYear && <p className="text-xs text-muted-foreground sm:col-span-2">Année : {selectedYear.startDate ?? 'début non renseigné'} → {selectedYear.endDate ?? 'fin non renseignée'}. Générer un autre régime archive le calendrier actif précédent.</p>}
              <div className="flex justify-end sm:col-span-2">
                <Button type="button" disabled={pending || !schoolYearId || periods.isLoading} onClick={() => void generateStandard()}>
                  {pending ? 'Traitement…' : 'Générer / compléter le calendrier standard'}
                </Button>
              </div>
            </div>

            <section className="flex flex-col gap-2" aria-label="Périodes enregistrées">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div><h3 className="text-sm font-medium">Calendrier scolaire</h3><p className="text-xs text-muted-foreground">Modifiez d’abord les dates du semestre, puis celles de ses périodes et examens.</p></div>
                {periods.data && periods.data.length > 0 && <span className="text-xs text-muted-foreground">{activeRows.length} élément(s) actif(s)</span>}
              </div>
              {periods.error ? (
                <div className="rounded-lg border border-destructive/40 p-3 text-sm">
                  <p>Impossible de charger les périodes.</p>
                  <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => void periods.mutate()}>Réessayer</Button>
                </div>
              ) : periods.isLoading ? (
                <p className="text-sm text-muted-foreground">Chargement des périodes…</p>
              ) : !activeRows.length ? (
                <p className="rounded-lg border p-3 text-sm text-muted-foreground">Aucun calendrier n’est encore défini. Générer le calendrier standard crée les semestres, périodes et examens selon le régime choisi.</p>
              ) : (
                <ul className="divide-y rounded-lg border px-3">{renderTree(ROOT)}</ul>
              )}
            </section>

            <details className="rounded-lg border p-3">
              <summary className="cursor-pointer text-sm font-medium">Ajouter un élément manuellement (cas particulier)</summary>
              <form onSubmit={submit} className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2">
                <div className="flex min-w-0 flex-col gap-2">
                  <Label htmlFor="academic-period-label">Nom</Label>
                  <Input id="academic-period-label" required maxLength={64} value={label} placeholder="Ex. Examen de rattrapage" onChange={(event) => setLabel(event.target.value)} />
                </div>
                <div className="flex min-w-0 flex-col gap-2">
                  <Label>Type</Label>
                  <Select value={manualType} onValueChange={(value) => {
                    const nextType = (value ?? 'PERIODE') as AcademicPeriodType
                    setManualType(nextType)
                    if (nextType === 'SEMESTRE' || nextType === 'TRIMESTRE') setParentId(ROOT)
                  }}>
                    <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>{Object.entries(TYPE_LABEL).filter(([value]) => parentId === ROOT || value === 'PERIODE' || value === 'EXAMEN').map(([value, text]) => <SelectItem key={value} value={value}>{text}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="flex min-w-0 flex-col gap-2 sm:col-span-2">
                  <Label>Semestre parent (facultatif)</Label>
                  <Select value={parentId} onValueChange={(value) => { setParentId(value ?? ROOT); if (value && manualType !== 'PERIODE' && manualType !== 'EXAMEN') setManualType('PERIODE') }}>
                    <SelectTrigger className="w-full"><SelectValue placeholder="Aucun parent" /></SelectTrigger>
                    <SelectContent><SelectItem value={ROOT}>Aucun parent</SelectItem>{possibleParents.map((period) => <SelectItem key={period.id} value={period.id}>{period.label}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="flex min-w-0 flex-col gap-2">
                  <Label htmlFor="academic-period-start">Date de début</Label>
                  <Input id="academic-period-start" type="date" required min={manualMin} max={manualMax} value={startDate} onChange={(event) => setStartDate(event.target.value)} />
                </div>
                <div className="flex min-w-0 flex-col gap-2">
                  <Label htmlFor="academic-period-end">Date de fin</Label>
                  <Input id="academic-period-end" type="date" required min={startDate || manualMin} max={manualMax} value={endDate} onChange={(event) => setEndDate(event.target.value)} />
                </div>
                <div className="flex justify-end sm:col-span-2">
                  <Button type="submit" variant="outline" disabled={pending || !schoolYearId || !label.trim() || !startDate || !endDate || periods.isLoading || !!periods.error}>{pending ? 'Ajout…' : 'Ajouter cet élément'}</Button>
                </div>
              </form>
            </details>
          </>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>Fermer</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
