import type { Currency } from '@/types/domain'

export function formatMoney(amount: number, currency: Currency = 'USD') {
  return new Intl.NumberFormat('fr-CD', {
    style: 'currency',
    currency,
    maximumFractionDigits: currency === 'CDF' ? 0 : 2,
    minimumFractionDigits: 0,
  }).format(amount)
}

export function formatNumber(value: number) {
  return new Intl.NumberFormat('fr-FR').format(value)
}

export function formatPercent(value: number, digits = 1) {
  if (!Number.isFinite(value)) return '—'
  return `${value.toFixed(digits).replace('.', ',')} %`
}

const dateFmt = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })
const shortFmt = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short' })
const longFmt = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const timeFmt = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' })

const parse = (value: string) => (value.length === 10 ? new Date(`${value}T00:00:00`) : new Date(value))

export const formatDate = (value?: string) => (value ? dateFmt.format(parse(value)) : '—')
export const formatShortDate = (value?: string) => (value ? shortFmt.format(parse(value)) : '—')
export const formatLongDate = (value?: string) => (value ? longFmt.format(parse(value)) : '—')
export const formatDateTime = (value?: string) => (value ? `${dateFmt.format(parse(value))} · ${timeFmt.format(parse(value))}` : '—')

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')
}

export const fullName = (p: { firstName: string; lastName: string; postName?: string }) =>
  [p.lastName, p.postName, p.firstName].filter(Boolean).join(' ')

export function downloadCsv(filename: string, rows: Record<string, string | number | null | undefined>[]) {
  if (rows.length === 0) return
  const headers = Object.keys(rows[0])
  const escape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const csv = [headers.map(escape).join(';'), ...rows.map((r) => headers.map((h) => escape(r[h])).join(';'))].join('\n')
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
