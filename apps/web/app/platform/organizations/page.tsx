'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { Plus } from 'lucide-react'
import { PageHeader } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { DataTable, type Column } from '@/components/tables/data-table'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { tenancyService, type OrganizationSummary } from '@/features/tenancy/service'
import { useAction } from '@/lib/hooks/use-school'
import { formatDate } from '@/lib/utils/format'

const columns: Column<OrganizationSummary>[] = [
  { id: 'name', header: 'Organisation', value: (organization) => organization.name, sortable: true, cell: (organization) => <span className="font-medium">{organization.name}</span> },
  { id: 'schools', header: 'Établissements', align: 'right', value: (organization) => organization.schoolCount, sortable: true, cell: (organization) => <span className="font-mono">{organization.schoolCount}</span> },
  { id: 'created', header: 'Création', value: (organization) => organization.createdAt, cell: (organization) => formatDate(organization.createdAt) },
]

export default function OrganizationsPage() {
  const { data, isLoading, error, mutate } = useSWR(['organizations'], () => tenancyService.organizations())
  const [open, setOpen] = useState(false)

  return (
    <RequirePermission permission="platform.organizations.manage">
      <PageHeader
        title="Organisations clientes"
        description="Chaque organisation regroupe un ou plusieurs établissements."
        actions={<Button onClick={() => setOpen(true)}><Plus />Nouvelle organisation</Button>}
      />
      <DataTable
        data={data}
        isLoading={isLoading}
        error={error}
        onRetry={mutate}
        columns={columns}
        getRowId={(organization) => organization.id}
        exportName="organisations"
        emptyDescription="Créez une organisation pour commencer à configurer ses établissements."
      />
      <CreateOrgDialog open={open} onOpenChange={setOpen} />
    </RequirePermission>
  )
}

function CreateOrgDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { exec, pending } = useAction()
  const [name, setName] = useState('')

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const trimmedName = name.trim()
    if (!trimmedName) return

    const created = await exec(
      () => tenancyService.createOrganization({ name: trimmedName }),
      { success: 'Organisation créée.', revalidate: ['organizations'] },
    )

    if (created) {
      setName('')
      onOpenChange(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Nouvelle organisation</DialogTitle>
            <DialogDescription>
              Crée l’espace client. Les établissements et leurs responsables se configureront ensuite.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor="organization-name">Nom</Label>
            <Input
              id="organization-name"
              required
              maxLength={255}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit" disabled={pending}>Créer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
