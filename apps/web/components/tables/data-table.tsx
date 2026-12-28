'use client'

import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Download, Printer, Search } from 'lucide-react'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/common/states'
import { downloadCsv } from '@/lib/utils/format'
import { cn } from '@/lib/utils'

export interface Column<T> {
  id: string
  header: string
  cell: (row: T) => React.ReactNode
  /** Value used for sorting, searching and CSV export */
  value?: (row: T) => string | number | null | undefined
  /** Optional value used only for sorting, when the exported/displayed value needs a different order. */
  sortValue?: (row: T) => string | number | null | undefined
  sortable?: boolean
  align?: 'left' | 'right' | 'center'
  className?: string
  hideOnMobile?: boolean
}

interface DataTableProps<T> {
  data: T[] | undefined
  columns: Column<T>[]
  getRowId: (row: T) => string
  isLoading?: boolean
  error?: unknown
  onRetry?: () => void
  searchPlaceholder?: string
  toolbar?: React.ReactNode
  exportName?: string
  printable?: boolean
  pageSize?: number
  emptyTitle?: string
  emptyDescription?: string
  onRowClick?: (row: T) => void
  caption?: string
  tableClassName?: string
}

export function DataTable<T>({
  data,
  columns,
  getRowId,
  isLoading,
  error,
  onRetry,
  searchPlaceholder = 'Rechercher…',
  toolbar,
  exportName,
  printable,
  pageSize = 12,
  emptyTitle = 'Aucun résultat',
  emptyDescription,
  onRowClick,
  caption,
  tableClassName,
}: DataTableProps<T>) {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<{ id: string; dir: 'asc' | 'desc' } | null>(null)
  const [page, setPage] = useState(0)

  const rows = useMemo(() => {
    let list = data ?? []
    const q = query.trim().toLowerCase()
    if (q) {
      list = list.filter((row) =>
        columns.some((c) => {
          const v = c.value?.(row)
          return v !== undefined && v !== null && String(v).toLowerCase().includes(q)
        }),
      )
    }
    if (sort) {
      const col = columns.find((c) => c.id === sort.id)
      if (col?.value || col?.sortValue) {
        list = [...list].sort((a, b) => {
          const va = col.sortValue?.(a) ?? col.value?.(a) ?? ''
          const vb = col.sortValue?.(b) ?? col.value?.(b) ?? ''
          const r = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), 'fr')
          return sort.dir === 'asc' ? r : -r
        })
      }
    }
    return list
  }, [data, query, sort, columns])

  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize))
  const current = Math.min(page, pageCount - 1)
  const visible = rows.slice(current * pageSize, current * pageSize + pageSize)

  const toggleSort = (id: string) => {
    setSort((s) => (s?.id !== id ? { id, dir: 'asc' } : s.dir === 'asc' ? { id, dir: 'desc' } : null))
  }

  const exportCsv = () => {
    downloadCsv(
      `${exportName}.csv`,
      rows.map((row) => Object.fromEntries(columns.filter((c) => c.value).map((c) => [c.header, c.value!(row) ?? '']))),
    )
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div data-print-hide className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <div className="relative w-full md:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setPage(0)
            }}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="pl-8"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {toolbar}
          {exportName && (
            <Button variant="outline" size="sm" onClick={exportCsv} disabled={rows.length === 0}>
              <Download data-icon="inline-start" />
              CSV
            </Button>
          )}
          {printable && (
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <Printer data-icon="inline-start" />
              Imprimer
            </Button>
          )}
        </div>
      </div>

      {error ? (
        <ErrorState error={error} onRetry={onRetry} />
      ) : isLoading && !data ? (
        <LoadingBlock rows={6} />
      ) : rows.length === 0 ? (
        <EmptyState title={emptyTitle} description={query ? 'Aucun élément ne correspond à votre recherche.' : emptyDescription} />
      ) : (
        <>
          <div className="overflow-hidden rounded-xl border bg-card">
            <Table className={tableClassName}>
              {caption && <caption className="sr-only">{caption}</caption>}
              <TableHeader>
                <TableRow className="bg-muted/50 hover:bg-muted/50">
                  {columns.map((c) => (
                    <TableHead
                      key={c.id}
                      className={cn(c.align === 'right' && 'text-right', c.align === 'center' && 'text-center', c.hideOnMobile && 'hidden md:table-cell', c.className)}
                      aria-sort={sort?.id === c.id ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                    >
                      {c.sortable && (c.value || c.sortValue) ? (
                        <button
                          type="button"
                          onClick={() => toggleSort(c.id)}
                          className={cn('inline-flex items-center gap-1 hover:text-foreground', c.align === 'right' && 'flex-row-reverse')}
                        >
                          {c.header}
                          {sort?.id === c.id ? sort.dir === 'asc' ? <ArrowUp className="size-3.5" /> : <ArrowDown className="size-3.5" /> : <ArrowUpDown className="size-3.5 opacity-50" />}
                        </button>
                      ) : (
                        c.header
                      )}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((row) => (
                  <TableRow
                    key={getRowId(row)}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={cn(onRowClick && 'cursor-pointer')}
                  >
                    {columns.map((c) => (
                      <TableCell
                        key={c.id}
                        className={cn(c.align === 'right' && 'text-right tabular-nums', c.align === 'center' && 'text-center', c.hideOnMobile && 'hidden md:table-cell', c.className)}
                      >
                        {c.cell(row)}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div data-print-hide className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
            <span>
              {rows.length} élément{rows.length > 1 ? 's' : ''}
            </span>
            {pageCount > 1 && (
              <div className="flex items-center gap-2">
                <span>
                  Page {current + 1} / {pageCount}
                </span>
                <Button variant="outline" size="icon-sm" onClick={() => setPage(current - 1)} disabled={current === 0} aria-label="Page précédente">
                  <ChevronLeft />
                </Button>
                <Button variant="outline" size="icon-sm" onClick={() => setPage(current + 1)} disabled={current >= pageCount - 1} aria-label="Page suivante">
                  <ChevronRight />
                </Button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
