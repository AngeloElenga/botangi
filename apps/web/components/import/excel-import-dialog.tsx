'use client'

import { useState } from 'react'
import { Download, FileSpreadsheet, Loader2, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { apiClient, getErrorMessage } from '@/lib/api/client'

type ImportKind = 'students' | 'staff'

interface ImportRowResult {
  row: number
  status: 'created' | 'already_present' | 'failed'
  message: string
}

interface ImportReport {
  processed_count: number
  created_count: number
  already_present_count: number
  failed_count: number
  rows: ImportRowResult[]
}

interface ImportResponse {
  data: ImportReport
}

const LABELS: Record<ImportKind, { title: string; noun: string }> = {
  students: { title: 'Importer des élèves', noun: 'élèves' },
  staff: { title: 'Importer du personnel', noun: 'membres du personnel' },
}

export function ExcelImportDialog({
  schoolId,
  kind,
  open,
  onOpenChange,
  onImported,
}: {
  schoolId: string
  kind: ImportKind
  open: boolean
  onOpenChange: (open: boolean) => void
  onImported: () => void
}) {
  const [file, setFile] = useState<File | null>(null)
  const [report, setReport] = useState<ImportReport | null>(null)
  const [busy, setBusy] = useState(false)
  const labels = LABELS[kind]
  const basePath = `/v1/establishments/${schoolId}/${kind}/import`

  async function downloadTemplate() {
    setBusy(true)
    try {
      const blob = await apiClient.download(`${basePath}/template`)
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = kind === 'students' ? 'eleves-botangi.xlsx' : 'personnel-botangi.xlsx'
      document.body.append(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(url)
    } catch (error) {
      toast.error(getErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function importFile() {
    if (!file) return
    setBusy(true)
    setReport(null)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const response = await apiClient.post<ImportResponse>(basePath, formData)
      setReport(response.data)
      if (response.data.created_count > 0) {
        onImported()
        toast.success(`${response.data.created_count} ${labels.noun} importé(s).`)
      } else if (response.data.failed_count === 0) {
        toast.success('Aucun nouveau dossier à créer. Les lignes étaient déjà importées.')
      }
    } catch (error) {
      toast.error(getErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  function close(open: boolean) {
    if (busy) return
    if (!open) {
      setFile(null)
      setReport(null)
    }
    onOpenChange(open)
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-h-[90vh] w-[min(44rem,calc(100vw-2rem))] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{labels.title}</DialogTitle>
          <DialogDescription>
            Téléchargez le modèle, remplissez une ligne par dossier, puis importez le fichier. Limite : 500 lignes et 5 Mo.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <Button type="button" variant="outline" className="w-fit" onClick={downloadTemplate} disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : <Download />}
            Télécharger le modèle Excel
          </Button>
          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed p-6 text-center hover:bg-muted/50">
            <FileSpreadsheet className="size-6 text-muted-foreground" />
            <span className="text-sm font-medium">{file?.name ?? 'Choisir un fichier Excel'}</span>
            <span className="text-xs text-muted-foreground">.xlsx, .xls ou .csv · 5 Mo maximum</span>
            <input
              type="file"
              accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
              className="sr-only"
              onChange={(event) => { setFile(event.target.files?.[0] ?? null); setReport(null) }}
              disabled={busy}
            />
          </label>
          <p className="text-xs text-muted-foreground">
            Les lignes réussies sont enregistrées immédiatement. Une ligne en erreur n’empêche pas les autres d’être traitées. Les dossiers déjà importés ne sont pas dupliqués.
          </p>

          {report && (
            <section aria-live="polite" className="flex flex-col gap-3 rounded-lg border p-3">
              <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                <ReportCount label="Lignes" value={report.processed_count} />
                <ReportCount label="Créés" value={report.created_count} />
                <ReportCount label="Déjà présents" value={report.already_present_count} />
                <ReportCount label="À corriger" value={report.failed_count} />
              </div>
              {report.failed_count > 0 && (
                <ul className="max-h-52 divide-y overflow-y-auto rounded border text-sm">
                  {report.rows.filter((row) => row.status === 'failed').map((row) => (
                    <li key={row.row} className="px-3 py-2">
                      <span className="font-medium">Ligne {row.row} :</span> {row.message}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => close(false)} disabled={busy}>Fermer</Button>
          <Button type="button" onClick={importFile} disabled={!file || busy}>
            {busy ? <Loader2 className="animate-spin" /> : <Upload />}
            {busy ? 'Import en cours…' : 'Importer le fichier'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ReportCount({ label, value }: { label: string; value: number }) {
  return <div className="rounded-md bg-muted/50 px-3 py-2"><p className="text-xs text-muted-foreground">{label}</p><p className="font-semibold tabular-nums">{value}</p></div>
}
