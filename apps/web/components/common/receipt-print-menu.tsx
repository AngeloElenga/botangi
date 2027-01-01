'use client'

import { Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'

export type ReceiptPrintFormat = 'thermal' | 'a4' | 'a5'

const FORMATS: { value: ReceiptPrintFormat; label: string }[] = [
  { value: 'thermal', label: 'Ticket thermique · 80 mm' },
  { value: 'a4', label: 'Papier A4' },
  { value: 'a5', label: 'Papier A5' },
]

export function ReceiptPrintMenu({
  disabled,
  onSelect,
  label = 'Reçu',
}: {
  disabled?: boolean
  onSelect: (format: ReceiptPrintFormat) => void
  label?: string
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button type="button" size="sm" variant="outline" disabled={disabled}><Printer />{label}</Button>} />
      <DropdownMenuContent align="end">
        {FORMATS.map((format) => <DropdownMenuItem key={format.value} onClick={() => onSelect(format.value)}>{format.label}</DropdownMenuItem>)}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
