'use client'

import { useRef, useState } from 'react'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'

interface ConfirmDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  confirmLabel?: string
  destructive?: boolean
  /** When set, a mandatory reason is collected (traceability of sensitive actions) */
  reasonLabel?: string
  onConfirm: (reason?: string) => Promise<void> | void
}

export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel = 'Confirmer', destructive, reasonLabel, onConfirm }: ConfirmDialogProps) {
  const [reason, setReason] = useState('')
  const [pending, setPending] = useState(false)
  const pendingRef = useRef(false)
  const needsReason = Boolean(reasonLabel)

  const handleConfirm = async () => {
    if (pendingRef.current) return

    pendingRef.current = true
    setPending(true)
    try {
      await onConfirm(needsReason ? reason.trim() : undefined)
      setReason('')
      onOpenChange(false)
    } finally {
      pendingRef.current = false
      setPending(false)
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {needsReason && (
          <div className="flex flex-col gap-2">
            <Label htmlFor="confirm-reason">{reasonLabel}</Label>
            <Textarea id="confirm-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} />
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Annuler</AlertDialogCancel>
          <Button
            variant={destructive ? 'destructive' : 'default'}
            disabled={pending || (needsReason && reason.trim().length < 3)}
            onClick={handleConfirm}
          >
            {pending ? 'Traitement…' : confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
