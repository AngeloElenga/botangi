'use client'

import { useEffect, useState } from 'react'
import useSWR from 'swr'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { staffService } from '@/features/staff/service'
import { studentsService, type ClassRow } from '@/features/students/service'
import { tenancyService } from '@/features/tenancy/service'
import { useAction } from '@/lib/hooks/use-school'
import type { AcademicStructureNode } from '@/types/domain'

const NONE = 'none'

export function EditClassDialog({ schoolId, classroom, onOpenChange }: { schoolId: string; classroom: ClassRow; onOpenChange: (open: boolean) => void }) {
  const yearId = classroom.schoolYearId ?? ''
  const structure = useSWR(yearId ? ['academic-structure', schoolId, yearId] : null, () => tenancyService.academicStructure(schoolId, yearId))
  const staff = useSWR(['staff', schoolId], () => staffService.list(schoolId))
  const [division, setDivision] = useState(classroom.division ?? '')
  const [capacity, setCapacity] = useState(String(classroom.capacity))
  const [nodeId, setNodeId] = useState(classroom.academicStructureNodeId ?? '')
  const [titularId, setTitularId] = useState(classroom.titularId ?? NONE)
  const { exec, pending } = useAction()
  const nodes = structure.data ?? []
  const activeNodes = nodes.filter((node) => node.isActive)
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
  const nodeLabel = (node: AcademicStructureNode) => getNodeChain(node).map((item) => item.label).join(' › ')
  const levelNodes = activeNodes
    .filter((node) => node.kind === 'niveau' && !activeNodes.some((child) => child.parentId === node.id))
    .sort((left, right) => {
      const leftPath = getNodeChain(left)
      const rightPath = getNodeChain(right)
      for (let index = 0; index < Math.min(leftPath.length, rightPath.length); index += 1) {
        const difference = leftPath[index].position - rightPath[index].position
        if (difference !== 0) return difference
      }
      return nodeLabel(left).localeCompare(nodeLabel(right), 'fr')
    })
  const newCapacity = Number(capacity)
  const exceedsCurrentCount = Number.isInteger(newCapacity) && newCapacity > 0 && classroom.studentCount > newCapacity

  useEffect(() => {
    setDivision(classroom.division ?? '')
    setCapacity(String(classroom.capacity))
    setNodeId(classroom.academicStructureNodeId ?? '')
    setTitularId(classroom.titularId ?? NONE)
  }, [classroom])

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!yearId || !nodeId || !Number.isInteger(newCapacity) || newCapacity < 1 || (division.trim() && !/^[A-Z]$/i.test(division.trim()))) return

    const updated = await exec(
      () => studentsService.updateClass(schoolId, classroom.id, {
        capacity: newCapacity,
        division: division.trim() ? division.trim().toUpperCase() : null,
        academicStructureNodeId: nodeId,
        titularId: titularId === NONE ? null : titularId,
      }),
      { success: 'Classe modifiée.', revalidate: ['classes', 'attendance-summary', 'students', 'enrollments'] },
    )

    if (updated) onOpenChange(false)
  }

  const canSubmit = Boolean(yearId && nodeId && Number.isInteger(newCapacity) && newCapacity > 0 && (!division.trim() || /^[A-Z]$/i.test(division.trim())))

  return (
    <Dialog open onOpenChange={(open) => { if (open || !pending) onOpenChange(open) }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Modifier {classroom.fullName ?? classroom.name}</DialogTitle>
          <DialogDescription>Le nom complet se mettra à jour d’après le rattachement pédagogique et la division.</DialogDescription>
        </DialogHeader>
        <form id="edit-class-form" onSubmit={submit} className="grid min-w-0 gap-4 sm:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-2 sm:col-span-2">
            <Label>Rattachement pédagogique</Label>
            <Select value={nodeId} onValueChange={(value) => setNodeId(value ?? '')} disabled={structure.isLoading || levelNodes.length === 0}>
              <SelectTrigger className="w-full"><SelectValue placeholder="Choisir un niveau…" /></SelectTrigger>
              <SelectContent>{levelNodes.map((node) => <SelectItem key={node.id} value={node.id}>{nodeLabel(node)}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="flex min-w-0 flex-col gap-2">
            <Label htmlFor="edit-class-division">Division / salle</Label>
            <Input id="edit-class-division" maxLength={1} value={division} onChange={(event) => setDivision(event.target.value.toUpperCase())} placeholder="A, B… (facultatif)" />
          </div>
          <div className="flex min-w-0 flex-col gap-2">
            <Label htmlFor="edit-class-capacity">Capacité maximale</Label>
            <Input id="edit-class-capacity" type="number" min={1} step={1} value={capacity} onChange={(event) => setCapacity(event.target.value)} />
          </div>
          {exceedsCurrentCount && <p className="text-sm text-warning-foreground sm:col-span-2">Attention : {classroom.studentCount} élèves sont déjà inscrits. La nouvelle capacité sera inférieure à cet effectif.</p>}
          <div className="flex min-w-0 flex-col gap-2 sm:col-span-2">
            <Label>Titulaire de classe</Label>
            <Select value={titularId} onValueChange={(value) => setTitularId(value ?? NONE)}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>Aucun titulaire</SelectItem>
                {(staff.data ?? []).filter((member) => member.category === 'enseignant' && member.status === 'actif').map((member) => <SelectItem key={member.id} value={member.id}>{member.firstName} {member.lastName}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>Annuler</Button>
          <Button type="submit" form="edit-class-form" disabled={!canSubmit || pending || structure.isLoading}>{pending ? 'Enregistrement…' : 'Enregistrer'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
