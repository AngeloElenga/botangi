'use client'

import { useEffect, useState } from 'react'
import useSWR from 'swr'
import { toast } from 'sonner'
import { Plus } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { tenancyService, type EstablishmentSummary } from '@/features/tenancy/service'
import { IS_DEMO } from '@/lib/config/env'
import { useAction } from '@/lib/hooks/use-school'
import type { AcademicRegime, AcademicStructureKind, AcademicStructureNode } from '@/types/domain'
const ACADEMIC_KIND_LABELS: Record<AcademicStructureKind, string> = {
  cycle: 'Cycle',
  niveau: 'Niveau',
  section: 'Section',
  option: 'Option',
  filiere: 'Filière',
}

export function AcademicSetupDialog({
  establishment,
  onOpenChange,
}: {
  establishment: EstablishmentSummary
  onOpenChange: (open: boolean) => void
}) {
  const schoolYears = useSWR(['school-years', establishment.id], () => tenancyService.schoolYears(establishment.id))
  const [schoolYearId, setSchoolYearId] = useState('')
  const structure = useSWR(schoolYearId ? ['academic-structure', establishment.id, schoolYearId] : null, () => tenancyService.academicStructure(establishment.id, schoolYearId))
  const { exec, pending } = useAction()
  const [yearLabel, setYearLabel] = useState('')
  const [yearStartDate, setYearStartDate] = useState('')
  const [yearEndDate, setYearEndDate] = useState('')
  const [yearIsCurrent, setYearIsCurrent] = useState(false)
  const [yearRegime, setYearRegime] = useState<AcademicRegime>('semestriel')
  const [nodeKind, setNodeKind] = useState<AcademicStructureKind>('cycle')
  const [nodeParentId, setNodeParentId] = useState('__root__')
  const [nodeLabel, setNodeLabel] = useState('')
  const [nodePosition, setNodePosition] = useState('0')
  const years = schoolYears.data ?? []
  const nodes = structure.data ?? []
  const selectedYear = years.find((year) => year.id === schoolYearId) ?? null
  const activeNodes = nodes.filter((node) => node.isActive)
  const schoolType = establishment.profile?.schoolType ?? ''
  const isItmProfile = isInstitutTechniqueMedical(schoolType)
  const isCombinedTechnicalProfile = isCombinedTechnicalSchoolType(schoolType)

  useEffect(() => {
    if (years.some((year) => year.id === schoolYearId)) return
    setSchoolYearId(years.find((year) => year.isCurrent)?.id ?? years[0]?.id ?? '')
  }, [schoolYearId, years])

  useEffect(() => {
    setNodeParentId('__root__')
  }, [schoolYearId])

  const submitYear = async (event: React.FormEvent) => {
    event.preventDefault()
    const label = yearLabel.trim()
    if (!label) return

    const created = await exec(
      () => tenancyService.createSchoolYear({
        establishmentId: establishment.id,
        label,
        startDate: yearStartDate || null,
        endDate: yearEndDate || null,
        isCurrent: yearIsCurrent,
        academicRegime: yearRegime,
      }),
      { success: 'Année scolaire créée.', revalidate: ['school-years'] },
    )

    if (created) {
      setSchoolYearId(created.id)
      setYearLabel('')
      setYearStartDate('')
      setYearEndDate('')
      setYearIsCurrent(false)
      setYearRegime('semestriel')
    }
  }

  const activateYear = () => {
    if (!selectedYear) return
    void exec(
      () => tenancyService.setSchoolYearCurrent(establishment.id, selectedYear.id, !selectedYear.isCurrent),
      { success: selectedYear.isCurrent ? 'Année scolaire désactivée.' : 'Année scolaire définie comme active.', revalidate: ['school-years'] },
    )
  }

  const completeStarterTemplate = async () => {
    if (!schoolYearId || !establishment.profile) return

    const result = await exec(
      () => tenancyService.completeAcademicStructureTemplate(establishment.id, schoolYearId),
      { revalidate: ['academic-structure'] },
    )

    if (!result) return
    if (!result.templateAvailable) {
      toast.info('Botangi ne propose pas encore de modèle automatique pour ce type. Configurez sa structure manuellement.')
      return
    }

    toast.success(result.createdCount > 0
      ? `${result.createdCount} éléments manquants ajoutés au modèle de départ.`
      : 'Le modèle de départ est déjà complet.')
  }

  const submitNode = async (event: React.FormEvent) => {
    event.preventDefault()
    const label = nodeLabel.trim()
    if (!schoolYearId || !label) return

    const created = await exec(
      () => tenancyService.createAcademicStructureNode({
        establishmentId: establishment.id,
        schoolYearId,
        parentId: nodeParentId === '__root__' ? null : nodeParentId,
        kind: nodeKind,
        label,
        position: Number.parseInt(nodePosition, 10) || 0,
      }),
      { success: 'Élément ajouté à la structure.', revalidate: ['academic-structure'] },
    )

    if (created) setNodeLabel('')
  }

  const renderNodes = (parentId: string | null, depth = 0): React.ReactNode => nodes
    .filter((node) => node.parentId === parentId)
    .map((node) => (
      <div key={node.id} className="flex flex-col gap-2">
        <AcademicStructureRow node={node} establishmentId={establishment.id} depth={depth} />
        {renderNodes(node.id, depth + 1)}
      </div>
    ))

  return (
    <Dialog open onOpenChange={(open) => { if (open || !pending) onOpenChange(open) }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Années et structure de {establishment.name}</DialogTitle>
          <DialogDescription>
            Configurez les années scolaires, puis construisez la hiérarchie qui correspond à cet établissement : cycles, niveaux, sections, options ou filières.
          </DialogDescription>
        </DialogHeader>

        <section className="flex flex-col gap-3 rounded-lg border p-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="flex flex-1 flex-col gap-2">
              <Label>Année scolaire sélectionnée</Label>
              <Select value={schoolYearId} onValueChange={(value) => setSchoolYearId(value ?? '')}>
                <SelectTrigger className="w-full"><SelectValue placeholder="Choisir une année…" /></SelectTrigger>
                <SelectContent>
                  {years.map((year) => (
                    <SelectItem key={year.id} value={year.id}>{year.label}{year.isCurrent ? ' · Active' : ''}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {selectedYear && (
              <Button type="button" variant="outline" disabled={pending} onClick={activateYear}>
                {selectedYear.isCurrent ? 'Retirer le statut actif' : 'Définir comme année active'}
              </Button>
            )}
          </div>
          {selectedYear && <p className="text-xs text-muted-foreground">{selectedYear.startDate ?? 'Début non renseigné'} → {selectedYear.endDate ?? 'Fin non renseignée'} · Régime {selectedYear.academicRegime === 'trimestriel' ? 'trimestriel' : 'semestriel'}</p>}
          {schoolYears.isLoading && <p className="text-sm text-muted-foreground">Chargement des années…</p>}

          <form onSubmit={submitYear} className="grid gap-3 border-t pt-3 sm:grid-cols-2">
            <div className="flex flex-col gap-2 sm:col-span-2">
              <Label htmlFor="school-year-label">Ajouter une année scolaire</Label>
              <Input id="school-year-label" required maxLength={64} placeholder="Ex. 2026–2027" value={yearLabel} onChange={(event) => setYearLabel(event.target.value)} />
              <p className="text-xs text-muted-foreground">Botangi propose les niveaux de base reconnus pour le profil de l’établissement. Les filières, options et cours restent configurables pour cette école et cette année.</p>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="school-year-start">Date de début (facultative)</Label>
              <Input id="school-year-start" type="date" value={yearStartDate} onChange={(event) => setYearStartDate(event.target.value)} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="school-year-end">Date de fin (facultative)</Label>
              <Input id="school-year-end" type="date" value={yearEndDate} onChange={(event) => setYearEndDate(event.target.value)} />
            </div>
            <div className="flex flex-col gap-2">
              <Label>Régime scolaire</Label>
              <Select value={yearRegime} onValueChange={(value) => setYearRegime((value ?? 'semestriel') as AcademicRegime)}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="semestriel">Semestriel · 2 semestres, périodes et examens</SelectItem>
                  <SelectItem value="trimestriel">Trimestriel · 3 trimestres</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input type="checkbox" checked={yearIsCurrent} onChange={(event) => setYearIsCurrent(event.target.checked)} />
              Définir cette année comme année active de l’établissement
            </label>
            <div className="sm:col-span-2 sm:flex sm:justify-end">
              <Button type="submit" disabled={pending || !yearLabel.trim()}><Plus />Créer l’année</Button>
            </div>
          </form>
        </section>

        {schoolYearId && (
          <section className="flex flex-col gap-3 rounded-lg border p-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h3 className="font-medium">Structure pédagogique</h3>
                <p className="text-xs text-muted-foreground">Chaque élément peut être placé sous un parent de la même année.</p>
              </div>
              {!IS_DEMO && !isCombinedTechnicalProfile && (
                <Button type="button" variant="outline" size="sm" disabled={pending || !establishment.profile} onClick={() => void completeStarterTemplate()}>
                  {pending ? 'Traitement…' : 'Compléter le modèle Botangi'}
                </Button>
              )}
            </div>
            {!IS_DEMO && <p className="text-xs text-muted-foreground">Cette action ajoute les éléments manquants du profil choisi sans supprimer les éléments déjà configurés.</p>}
            {isItmProfile && (
              <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">
                Socle ITM proposé (A2) : <span className="font-medium text-foreground">Humanités techniques (ITM) &gt; Sciences de santé</span>.
                Ajoutez sous cette section les filières autorisées par l’établissement, puis leurs niveaux de 1re à 4e année A2. Botangi ne choisit pas les filières à votre place, car elles varient d’une école à l’autre.
              </p>
            )}
            {isCombinedTechnicalProfile && (
              <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">
                Le profil actuel regroupe les ITM, ITI et ITP. Pour obtenir le socle A2 d’un ITM, fermez cette fenêtre, choisissez « Institut technique médical (ITM) » dans « Modifier le profil », puis revenez ici. Le profil général reste adapté aux autres établissements techniques.
              </p>
            )}
            <form onSubmit={submitNode} className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label>Type d’élément</Label>
                <Select value={nodeKind} onValueChange={(value) => setNodeKind(value as AcademicStructureKind)}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {(Object.keys(ACADEMIC_KIND_LABELS) as AcademicStructureKind[]).map((kind) => (
                      <SelectItem key={kind} value={kind}>{ACADEMIC_KIND_LABELS[kind]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-2">
                <Label>Élément parent (facultatif)</Label>
                <Select value={nodeParentId} onValueChange={(value) => setNodeParentId(value ?? '__root__')}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__root__">Racine</SelectItem>
                    {activeNodes.map((node) => (
                      <SelectItem key={node.id} value={node.id}>{ACADEMIC_KIND_LABELS[node.kind]} · {node.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="academic-node-label">Libellé</Label>
                <Input id="academic-node-label" required maxLength={255} value={nodeLabel} onChange={(event) => setNodeLabel(event.target.value)} />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="academic-node-position">Ordre d’affichage</Label>
                <Input id="academic-node-position" type="number" min={0} max={65535} value={nodePosition} onChange={(event) => setNodePosition(event.target.value)} />
              </div>
              <div className="sm:col-span-2 sm:flex sm:justify-end">
                <Button type="submit" disabled={pending || !nodeLabel.trim()}><Plus />Ajouter à la structure</Button>
              </div>
            </form>
            {structure.isLoading && <p className="text-sm text-muted-foreground">Chargement de la structure…</p>}
            {!structure.isLoading && nodes.length === 0 && isItmProfile && <p className="text-sm text-muted-foreground">Aucun élément n’est encore enregistré. Cliquez sur « Compléter le modèle Botangi » pour créer le cycle et la section ITM, puis ajoutez les filières et niveaux propres à cet établissement.</p>}
            {!structure.isLoading && nodes.length === 0 && !isItmProfile && !isCombinedTechnicalProfile && <p className="text-sm text-muted-foreground">Aucun modèle de départ n’est défini pour ce profil. Ajoutez les cycles, niveaux, sections, options ou filières de l’établissement.</p>}
            <div className="flex flex-col gap-2">{renderNodes(null)}</div>
          </section>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>Fermer</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function normalizeSchoolType(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}

function isInstitutTechniqueMedical(value: string): boolean {
  return ['itm', 'institut technique medical', 'institut technique medical a2', 'institut technique medical itm', 'institut technique medical itm a2']
    .includes(normalizeSchoolType(value))
}

function isCombinedTechnicalSchoolType(value: string): boolean {
  const normalized = normalizeSchoolType(value)
  return normalized.includes('secondaire technique et professionnel')
    && normalized.includes('itm')
    && normalized.includes('iti')
    && normalized.includes('itp')
}

function AcademicStructureRow({ node, establishmentId, depth }: { node: AcademicStructureNode; establishmentId: string; depth: number }) {
  const { exec, pending } = useAction()
  const toggleActive = () => exec(
    () => tenancyService.setAcademicStructureNodeActive(establishmentId, node.id, !node.isActive),
    { success: node.isActive ? 'Élément désactivé.' : 'Élément réactivé.', revalidate: ['academic-structure'] },
  )

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3" style={{ marginLeft: `${depth * 1.25}rem` }}>
      <div className="min-w-0">
        <p className="font-medium">{node.label}</p>
        <p className="text-xs text-muted-foreground">{ACADEMIC_KIND_LABELS[node.kind]}</p>
      </div>
      <div className="flex items-center gap-2">
        <Badge variant={node.isActive ? 'secondary' : 'outline'}>{node.isActive ? 'Actif' : 'Désactivé'}</Badge>
        <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => void toggleActive()}>
          {node.isActive ? 'Désactiver' : 'Réactiver'}
        </Button>
      </div>
    </div>
  )
}
