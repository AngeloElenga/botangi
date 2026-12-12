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
  const [name, setName] = useState('')
  const [capacity, setCapacity] = useState('')
  const { exec, pending } = useAction()
  const schoolYearOptions = years.data ?? []
  const nodes = structure.data ?? []
  const activeNodes = nodes.filter((node) => node.isActive)
  const selectedYear = schoolYearOptions.find((year) => year.id === schoolYearId)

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

  const structurePath = (node: AcademicStructureNode) => {
    const labels = [node.label]
    let parentId = node.parentId
    let depth = 0
    while (parentId && depth < nodes.length) {
      const parent = nodes.find((item) => item.id === parentId)
      if (!parent) break
      labels.unshift(parent.label)
      parentId = parent.parentId
      depth += 1
    }
    return labels.join(' › ')
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const parsedCapacity = Number(capacity)
    if (!name.trim() || !schoolYearId || !nodeId || !Number.isInteger(parsedCapacity) || parsedCapacity < 1) return

    const classroom = await exec(
      () => studentsService.createClass(schoolId, {
        schoolYearId,
        academicStructureNodeId: nodeId,
        name: name.trim(),
        capacity: parsedCapacity,
      }),
      { success: 'Classe créée.', revalidate: ['classes'] },
    )

    if (classroom) onOpenChange(false)
  }

  const canSubmit = Boolean(name.trim() && schoolYearId && nodeId && Number.isInteger(Number(capacity)) && Number(capacity) > 0)

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Créer une classe</DialogTitle>
          <DialogDescription>La classe sera rattachée à une année et à un élément de la structure de cet établissement.</DialogDescription>
        </DialogHeader>
        {schoolYearOptions.length === 0 && !years.isLoading ? (
          <p className="text-sm text-muted-foreground">Créez d’abord une année scolaire et sa structure dans les paramètres de l’établissement.</p>
        ) : (
          <form id="create-class-form" onSubmit={submit} className="grid gap-4">
            <div className="flex flex-col gap-2">
              <Label>Année scolaire</Label>
              <Select value={schoolYearId} onValueChange={(value) => setSchoolYearId(value ?? '')}>
                <SelectTrigger className="w-full"><SelectValue placeholder="Choisir une année…" /></SelectTrigger>
                <SelectContent>
                  {schoolYearOptions.map((year) => <SelectItem key={year.id} value={year.id}>{year.label}{year.isCurrent ? ' · Active' : ''}</SelectItem>)}
                </SelectContent>
              </Select>
              {selectedYear && <p className="text-xs text-muted-foreground">Les classes créées seront conservées dans cette année.</p>}
            </div>
            <div className="flex flex-col gap-2">
              <Label>Rattachement pédagogique</Label>
              <Select value={nodeId} onValueChange={(value) => setNodeId(value ?? '')} disabled={!schoolYearId || activeNodes.length === 0}>
                <SelectTrigger className="w-full"><SelectValue placeholder="Choisir un niveau, une section, une option…" /></SelectTrigger>
                <SelectContent>
                  {activeNodes.map((node) => <SelectItem key={node.id} value={node.id}>{structurePath(node)}</SelectItem>)}
                </SelectContent>
              </Select>
              {!structure.isLoading && schoolYearId && activeNodes.length === 0 && <p className="text-xs text-muted-foreground">Aucun élément actif. Ajoutez d’abord un cycle, niveau, section, option ou filière dans les paramètres.</p>}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="class-name">Nom de la classe</Label>
                <Input id="class-name" required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} placeholder="Ex. 1re A" />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="class-capacity">Capacité</Label>
                <Input id="class-capacity" required type="number" min={1} step={1} value={capacity} onChange={(event) => setCapacity(event.target.value)} placeholder="Nombre d’élèves" />
              </div>
            </div>
          </form>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Annuler</Button>
          {schoolYearOptions.length > 0 && <Button type="submit" form="create-class-form" disabled={!canSubmit || pending || structure.isLoading}>Créer la classe</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
