'use client'

import { useEffect, useState } from 'react'
import useSWR from 'swr'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { tenancyService } from '@/features/tenancy/service'
import { studentsService } from '@/features/students/service'
import { useAction } from '@/lib/hooks/use-school'
import type { AcademicStructureNode } from '@/types/domain'

export function CreateClassDialog({ schoolId, selectedSchoolYearId, onOpenChange }: { schoolId: string; selectedSchoolYearId: string; onOpenChange: (open: boolean) => void }) {
  const years = useSWR(['school-years', schoolId], () => tenancyService.schoolYears(schoolId))
  const [schoolYearId, setSchoolYearId] = useState(selectedSchoolYearId)
  const [yearInitialized, setYearInitialized] = useState(false)
  const structure = useSWR(schoolYearId ? ['academic-structure', schoolId, schoolYearId] : null, () => tenancyService.academicStructure(schoolId, schoolYearId))
  const [nodeId, setNodeId] = useState('')
  const [division, setDivision] = useState('')
  const [capacity, setCapacity] = useState('45')
  const { exec, pending } = useAction()
  const schoolYearOptions = years.data ?? []
  const nodes = structure.data ?? []
  const activeNodes = nodes.filter((node) => node.isActive)
  const selectedYear = schoolYearOptions.find((year) => year.id === schoolYearId)

  const getNodeChain = (node: AcademicStructureNode) => {
    const chain = [node]
    let parentId = node.parentId

    while (parentId && chain.length <= nodes.length) {
      const parent = nodes.find((item) => item.id === parentId)
      if (!parent) break
      chain.unshift(parent)
      parentId = parent.parentId
    }

    return chain
  }

  const structurePath = (node: AcademicStructureNode) => getNodeChain(node).map((item) => item.label).join(' › ')

  const rootIdsWithSpecializations = new Set(
    activeNodes
      .filter((node) => node.kind === 'option' || node.kind === 'filiere')
      .map((node) => getNodeChain(node))
      .filter((chain) => chain.every((item) => item.isActive))
      .map((chain) => chain[0]?.id)
      .filter((id): id is string => Boolean(id)),
  )

  const classLevelNodes = activeNodes
    .filter((node) => {
      if (node.kind !== 'niveau') return false
      if (activeNodes.some((child) => child.parentId === node.id)) return false

      const chain = getNodeChain(node)
      if (!chain.every((item) => item.isActive)) return false
      const belongsToSpecialization = chain.some((item) => item.kind === 'option' || item.kind === 'filiere')
      const rootId = chain[0]?.id

      return belongsToSpecialization || !rootIdsWithSpecializations.has(rootId ?? '')
    })
    .sort((left, right) => {
      const leftChain = getNodeChain(left)
      const rightChain = getNodeChain(right)
      const length = Math.min(leftChain.length, rightChain.length)

      for (let index = 0; index < length; index += 1) {
        const orderDifference = leftChain[index].position - rightChain[index].position
        if (orderDifference !== 0) return orderDifference
      }

      return structurePath(left).localeCompare(structurePath(right), 'fr')
    })

  useEffect(() => {
    if (yearInitialized || schoolYearOptions.length === 0) return
    setSchoolYearId(
      schoolYearOptions.find((year) => year.id === selectedSchoolYearId)?.id
        ?? schoolYearOptions.find((year) => year.isCurrent)?.id
        ?? schoolYearOptions[0]?.id
        ?? '',
    )
    setYearInitialized(true)
  }, [schoolYearOptions, selectedSchoolYearId, yearInitialized])

  useEffect(() => {
    setNodeId('')
  }, [schoolYearId])

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const parsedCapacity = Number(capacity)
    if (!schoolYearId || !nodeId || !Number.isInteger(parsedCapacity) || parsedCapacity < 1) return

    const classroom = await exec(
      () => studentsService.createClass(schoolId, {
        schoolYearId,
        academicStructureNodeId: nodeId,
        division: division.trim() ? division.trim().toUpperCase() : null,
        capacity: parsedCapacity,
      }),
      { success: 'Classe créée.', revalidate: ['classes', 'attendance-summary'] },
    )

    if (classroom) onOpenChange(false)
  }

  const canSubmit = Boolean(schoolYearId && nodeId && Number.isInteger(Number(capacity)) && Number(capacity) > 0 && (!division.trim() || /^[A-Z]$/i.test(division.trim())))

  return (
    <Dialog open onOpenChange={(open) => { if (open || !pending) onOpenChange(open) }}>
      <DialogContent className="overflow-x-hidden sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Créer une classe</DialogTitle>
          <DialogDescription>Ajoutez une salle supplémentaire (A, B…) ou un cas particulier. Pour créer les classes de tous les niveaux, utilisez « Générer depuis la structure ».</DialogDescription>
        </DialogHeader>
        {schoolYearOptions.length === 0 && !years.isLoading ? (
          <p className="text-sm text-muted-foreground">Créez d’abord une année scolaire et sa structure dans les paramètres de l’établissement.</p>
        ) : (
          <form id="create-class-form" onSubmit={submit} className="grid min-w-0 gap-4">
            <div className="flex min-w-0 flex-col gap-2">
              <Label>Année scolaire</Label>
              <Select value={schoolYearId} onValueChange={(value) => setSchoolYearId(value ?? '')}>
                <SelectTrigger className="w-full min-w-0"><SelectValue placeholder="Choisir une année…" /></SelectTrigger>
                <SelectContent>
                  {schoolYearOptions.map((year) => <SelectItem key={year.id} value={year.id}>{year.label}{year.isCurrent ? ' · Active' : ''}</SelectItem>)}
                </SelectContent>
              </Select>
              {selectedYear && <p className="text-xs text-muted-foreground">Les classes créées seront conservées dans cette année.</p>}
            </div>
            <div className="flex min-w-0 flex-col gap-2">
              <Label>Rattachement pédagogique</Label>
              <Select value={nodeId} onValueChange={(value) => setNodeId(value ?? '')} disabled={!schoolYearId || classLevelNodes.length === 0}>
                <SelectTrigger className="w-full min-w-0"><SelectValue placeholder="Choisir un niveau de classe…" /></SelectTrigger>
                <SelectContent>
                  {classLevelNodes.map((node) => <SelectItem key={node.id} value={node.id}>{structurePath(node)}</SelectItem>)}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">Choisissez la dernière ligne du chemin, par exemple « Primaire › 1re année ». Les cycles parents ne sont pas des classes.</p>
              {!structure.isLoading && schoolYearId && classLevelNodes.length === 0 && <p className="text-xs text-muted-foreground">Aucun niveau de classe actif n’est configuré. Ajoutez ou complétez les niveaux dans les paramètres pédagogiques.</p>}
            </div>
            <div className="grid min-w-0 grid-cols-1 gap-4">
              <div className="flex min-w-0 flex-col gap-2">
                <Label htmlFor="class-division">Division / salle (facultative)</Label>
                <Input id="class-division" maxLength={1} value={division} onChange={(event) => setDivision(event.target.value.toUpperCase())} placeholder="Laisser vide si une seule salle" />
                <p className="text-xs text-muted-foreground">Utilisez A, B… pour une deuxième salle. Botangi nomme la classe à partir de son rattachement pédagogique.</p>
              </div>
              <div className="flex min-w-0 flex-col gap-2">
                <Label htmlFor="class-capacity">Capacité</Label>
                <Input id="class-capacity" required type="number" min={1} step={1} value={capacity} onChange={(event) => setCapacity(event.target.value)} />
                <p className="text-xs text-muted-foreground">Effectif maximal prévu pour cette division.</p>
              </div>
            </div>
          </form>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>Annuler</Button>
          {schoolYearOptions.length > 0 && <Button type="submit" form="create-class-form" disabled={!canSubmit || pending || structure.isLoading}>Créer la classe</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
