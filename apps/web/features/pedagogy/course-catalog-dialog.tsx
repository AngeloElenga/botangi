'use client'

import { useEffect, useMemo, useState } from 'react'
import useSWR from 'swr'
import { Pencil, Plus } from 'lucide-react'
import { Status } from '@/components/common/status-badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { pedagogyService, type AcademicCourseInput } from '@/features/pedagogy/service'
import { tenancyService } from '@/features/tenancy/service'
import { useAction } from '@/lib/hooks/use-school'
import type { AcademicStructureNode, Subject } from '@/types/domain'

export function CourseCatalogDialog({ establishmentId, onOpenChange }: { establishmentId: string; onOpenChange: (open: boolean) => void }) {
  const years = useSWR(['school-years', establishmentId], () => tenancyService.schoolYears(establishmentId))
  const [schoolYearId, setSchoolYearId] = useState('')
  const structure = useSWR(schoolYearId ? ['academic-structure', establishmentId, schoolYearId] : null, () => tenancyService.academicStructure(establishmentId, schoolYearId))
  const courses = useSWR(schoolYearId ? ['academic-courses', establishmentId, schoolYearId] : null, () => pedagogyService.academicCourses(establishmentId, schoolYearId))
  const { exec, pending } = useAction()
  const [editing, setEditing] = useState<Subject | null>(null)
  const [nodeId, setNodeId] = useState('')
  const [code, setCode] = useState('')
  const [label, setLabel] = useState('')
  const [activityType, setActivityType] = useState('')

  const yearOptions = years.data ?? []
  const structureNodes = structure.data ?? []
  const activeNodes = useMemo(() => structureNodes.filter((node) => node.isActive), [structureNodes])
  const levelOptions = useMemo(() => activeNodes
    .filter((node) => node.kind === 'niveau' && !activeNodes.some((child) => child.parentId === node.id))
    .filter((node) => getNodeChain(node, structureNodes).every((part) => part.isActive))
    .sort((left, right) => compareNodeOrder(left, right, structureNodes)), [activeNodes, structureNodes])

  useEffect(() => {
    if (yearOptions.some((year) => year.id === schoolYearId)) return
    setSchoolYearId(yearOptions.find((year) => year.isCurrent)?.id ?? yearOptions[0]?.id ?? '')
  }, [schoolYearId, years.data])

  useEffect(() => {
    if (editing?.schoolYearId && editing.schoolYearId !== schoolYearId) setEditing(null)
    if (!levelOptions.some((node) => node.id === nodeId)) setNodeId(levelOptions[0]?.id ?? '')
  }, [editing?.schoolYearId, levelOptions, nodeId, schoolYearId])

  const clearForm = () => {
    setEditing(null)
    setCode('')
    setLabel('')
    setActivityType('')
  }

  const startEditing = (course: Subject) => {
    setEditing(course)
    setNodeId(course.academicStructureNodeId ?? '')
    setCode(course.code)
    setLabel(course.name)
    setActivityType(course.activityType ?? '')
  }

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!code.trim() || !label.trim() || (!editing && (!schoolYearId || !nodeId))) return

    const result = await exec(
      () => editing
        ? pedagogyService.updateAcademicCourse(establishmentId, editing.id, { code, label, activityType })
        : pedagogyService.createAcademicCourse(establishmentId, {
          schoolYearId,
          academicStructureNodeId: nodeId,
          code,
          label,
          activityType,
        } satisfies AcademicCourseInput),
      { success: editing ? 'Cours modifié.' : 'Cours ajouté à la structure.', revalidate: ['academic-courses'] },
    )

    if (result) {
      clearForm()
      await courses.mutate()
    }
  }

  const toggleActive = async (course: Subject) => {
    const result = await exec(
      () => pedagogyService.setAcademicCourseActive(establishmentId, course.id, course.isActive === false),
      { success: course.isActive === false ? 'Cours réactivé.' : 'Cours désactivé.', revalidate: ['academic-courses'] },
    )
    if (result) await courses.mutate()
  }

  return (
    <Dialog open onOpenChange={(open) => { if (open || !pending) onOpenChange(open) }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Référentiel des cours</DialogTitle>
          <DialogDescription>Configurez les cours par année et par niveau de cet établissement. Les codes, intitulés et types d’activité restent propres à sa structure.</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-2">
          <Label htmlFor="course-school-year">Année scolaire</Label>
          <Select value={schoolYearId} onValueChange={(value) => { setSchoolYearId(value ?? ''); clearForm() }}>
            <SelectTrigger id="course-school-year" className="w-full"><SelectValue placeholder="Choisir une année…" /></SelectTrigger>
            <SelectContent>{yearOptions.map((year) => <SelectItem key={year.id} value={year.id}>{year.label}{year.isCurrent ? ' · Active' : ''}</SelectItem>)}</SelectContent>
          </Select>
          {years.error && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">
              <p>Impossible de charger les années scolaires.</p>
              <Button type="button" size="sm" variant="outline" disabled={years.isValidating} onClick={() => void years.mutate()}>{years.isValidating ? 'Chargement…' : 'Réessayer'}</Button>
            </div>
          )}
          {yearOptions.length === 0 && !years.isLoading && <p className="text-sm text-muted-foreground">Créez d’abord une année scolaire dans « Années et structure pédagogique ».</p>}
        </div>

        {schoolYearId && (
          <>
            <form onSubmit={save} className="grid gap-3 rounded-lg border p-3 sm:grid-cols-2">
              <div className="flex flex-col gap-2 sm:col-span-2">
                <Label htmlFor="course-level">Niveau de rattachement</Label>
                <Select value={nodeId} disabled={Boolean(editing) || levelOptions.length === 0} onValueChange={(value) => setNodeId(value ?? '')}>
                  <SelectTrigger id="course-level" className="w-full"><SelectValue placeholder="Choisir un niveau…" /></SelectTrigger>
                  <SelectContent>{levelOptions.map((node) => <SelectItem key={node.id} value={node.id}>{nodePath(node, structureNodes)}</SelectItem>)}</SelectContent>
                </Select>
                {structure.error && (
                  <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-destructive">
                    <p>Impossible de charger la structure pédagogique.</p>
                    <Button type="button" size="sm" variant="outline" disabled={structure.isValidating} onClick={() => void structure.mutate()}>{structure.isValidating ? 'Chargement…' : 'Réessayer'}</Button>
                  </div>
                )}
                {levelOptions.length === 0 && !structure.isLoading && !structure.error && <p className="text-xs text-muted-foreground">Ajoutez ou complétez d’abord les niveaux terminaux dans la structure pédagogique.</p>}
              </div>
              <fieldset disabled={pending} className="grid gap-3 sm:col-span-2 sm:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="course-code">Code du cours</Label>
                  <Input id="course-code" required maxLength={32} pattern="[A-Za-z0-9._-]+" title="Utilisez des lettres, chiffres, points, tirets ou soulignements." value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} placeholder="Ex. BIO01" />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="course-label">Intitulé</Label>
                  <Input id="course-label" required maxLength={160} value={label} onChange={(event) => setLabel(event.target.value)} placeholder="Ex. Biologie" />
                </div>
                <div className="flex flex-col gap-2 sm:col-span-2">
                  <Label htmlFor="course-activity">Type d’activité (facultatif)</Label>
                  <Input id="course-activity" maxLength={64} value={activityType} onChange={(event) => setActivityType(event.target.value)} placeholder="Ex. Théorie, laboratoire, pratique, stage…" />
                  <p className="text-xs text-muted-foreground">Saisissez l’intitulé utilisé par votre établissement ; ce champ ne fixe aucun barème.</p>
                </div>
                <div className="flex flex-wrap justify-end gap-2 sm:col-span-2">
                  {editing && <Button type="button" variant="outline" disabled={pending} onClick={clearForm}>Annuler la modification</Button>}
                  <Button type="submit" disabled={pending || !schoolYearId || !nodeId || !code.trim() || !label.trim()}>
                    {editing ? <Pencil /> : <Plus />}{pending ? 'Enregistrement…' : editing ? 'Enregistrer' : 'Ajouter le cours'}
                  </Button>
                </div>
              </fieldset>
            </form>

            <section className="flex flex-col gap-2">
              <h3 className="text-sm font-medium">Cours configurés</h3>
              {courses.isLoading && <p className="text-sm text-muted-foreground">Chargement des cours…</p>}
              {courses.error && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">
                  <p>Impossible de charger les cours de cette année.</p>
                  <Button type="button" size="sm" variant="outline" disabled={courses.isValidating} onClick={() => void courses.mutate()}>{courses.isValidating ? 'Chargement…' : 'Réessayer'}</Button>
                </div>
              )}
              {!courses.isLoading && !courses.error && (courses.data?.length ?? 0) === 0 && <p className="text-sm text-muted-foreground">Aucun cours n’est encore configuré pour cette année.</p>}
              {(courses.data ?? []).map((course) => (
                <div key={course.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
                  <div className="min-w-0">
                    <p className="font-medium">{course.name} <span className="ml-1 font-mono text-xs text-muted-foreground">{course.code}</span></p>
                    <p className="text-xs text-muted-foreground">{course.structureLabel ?? nodePath(structureNodes.find((node) => node.id === course.academicStructureNodeId), structureNodes)}{course.activityType ? ` · ${course.activityType}` : ''}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Status value={course.isActive === false ? 'desactive' : 'actif'} />
                    <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => startEditing(course)}>Modifier</Button>
                    <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => void toggleActive(course)}>{course.isActive === false ? 'Réactiver' : 'Désactiver'}</Button>
                  </div>
                </div>
              ))}
            </section>
          </>
        )}

        <DialogFooter><Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>Fermer</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function getNodeChain(node: AcademicStructureNode, nodes: AcademicStructureNode[]): AcademicStructureNode[] {
  const chain = [node]
  const visited = new Set([node.id])
  let parentId = node.parentId

  while (parentId && chain.length <= nodes.length) {
    if (visited.has(parentId)) return []
    visited.add(parentId)
    const parent = nodes.find((item) => item.id === parentId)
    if (!parent) return []
    chain.unshift(parent)
    parentId = parent.parentId
  }

  return chain
}

function nodePath(node: AcademicStructureNode | undefined, nodes: AcademicStructureNode[]): string {
  if (!node) return 'Niveau introuvable'
  return getNodeChain(node, nodes).map((item) => item.label).join(' › ')
}

function compareNodeOrder(left: AcademicStructureNode, right: AcademicStructureNode, nodes: AcademicStructureNode[]): number {
  const leftChain = getNodeChain(left, nodes)
  const rightChain = getNodeChain(right, nodes)
  const sharedDepth = Math.min(leftChain.length, rightChain.length)

  for (let index = 0; index < sharedDepth; index += 1) {
    const positionDifference = leftChain[index].position - rightChain[index].position
    if (positionDifference !== 0) return positionDifference
  }

  return nodePath(left, nodes).localeCompare(nodePath(right, nodes), 'fr')
}
