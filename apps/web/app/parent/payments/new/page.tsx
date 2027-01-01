'use client'

import { Suspense, useMemo, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import useSWR from 'swr'
import { ArrowLeft, Smartphone } from 'lucide-react'
import Link from 'next/link'
import { PageHeader } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/common/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { parentService } from '@/features/parent/service'
import { useAuth } from '@/lib/auth/auth-context'
import { useAction } from '@/lib/hooks/use-school'
import { formatMoney } from '@/lib/utils/format'
import { createIdempotencyKey } from '@/lib/utils/idempotency-key'
import type { Currency } from '@/types/domain'

function roundMoney(value: number) { return Math.round((value + Number.EPSILON) * 100) / 100 }

function PaymentForm() {
  const { session } = useAuth()
  const guardianId = session?.guardianId ?? ''
  const router = useRouter()
  const params = useSearchParams()
  const children = useSWR(guardianId ? ['parent-children', guardianId] : null, () => parentService.children(guardianId))
  const [studentId, setStudentId] = useState(params.get('student') ?? '')
  const child = useSWR(guardianId && studentId ? ['parent-child', guardianId, studentId] : null, () => parentService.child(guardianId, studentId))
  const [allocations, setAllocations] = useState<Record<string, string>>({})
  const [currency, setCurrency] = useState<Currency>('USD')
  const [operator, setOperator] = useState('ORANGE_MONEY')
  const [phone, setPhone] = useState('')
  const idempotencyKey = useRef('')
  const { exec, pending } = useAction()
  const dueLines = useMemo(() => (child.data?.charges ?? []).filter((charge) => charge.balance > 0), [child.data?.charges])
  const selected = dueLines.flatMap((charge) => {
    const amount = Number(allocations[charge.id] ?? 0)
    return amount > 0 ? [{ charge, amount: roundMoney(amount) }] : []
  })
  const hasConversion = selected.some(({ charge }) => charge.currency !== currency)
  const canEstimate = !hasConversion || (child.data?.todayExchangeRate ?? 0) > 0
  const amountToPay = selected.reduce((sum, { charge, amount }) => {
    if (charge.currency === currency) return sum + amount
    const rate = child.data?.todayExchangeRate ?? 0
    return sum + (charge.currency === 'USD' ? amount * rate : amount / rate)
  }, 0)
  const displayedAmount = canEstimate ? roundMoney(amountToPay) : 0

  const setAmount = (chargeId: string, value: string, maximum: number) => {
    if (value === '') { idempotencyKey.current = ''; setAllocations((current) => ({ ...current, [chargeId]: '' })); return }
    const amount = Number(value)
    if (!Number.isFinite(amount) || amount < 0) return
    idempotencyKey.current = ''
    setAllocations((current) => ({ ...current, [chargeId]: String(Math.min(maximum, amount)) }))
  }

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!studentId || selected.length === 0 || !canEstimate) return
    void exec(async () => {
      idempotencyKey.current ||= createIdempotencyKey()
      const transaction = await parentService.initiateMobilePayment(studentId, {
        operator,
        payer_phone: phone,
        currency,
        idempotency_key: idempotencyKey.current,
        allocations: selected.map(({ charge, amount }) => ({ charge_id: Number(charge.id), amount_applied: amount.toFixed(2) })),
      })
      router.push(`/parent/payments/${transaction.id}`)
    })
  }

  return (
    <RequirePermission permission="parent.portal">
      <Button variant="ghost" size="sm" nativeButton={false} render={<Link href={studentId ? `/parent/children/${studentId}` : '/parent'} />}><ArrowLeft />Retour</Button>
      <PageHeader title="Payer les frais scolaires" description="Choisissez un enfant, les frais à régler et le numéro Mobile Money qui effectuera le paiement." />
      {children.error ? <ErrorState error={children.error} onRetry={children.mutate} /> : !children.data ? <LoadingBlock rows={3} /> : children.data.length === 0 ? <EmptyState icon={Smartphone} title="Aucun enfant associé" /> : (
        <form className="flex flex-col gap-5" onSubmit={submit}>
          <section className="rounded-xl border bg-card p-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2"><Label htmlFor="payment-student">Enfant et établissement</Label><select id="payment-student" className="h-10 rounded-md border bg-background px-3 text-sm" value={studentId} onChange={(event) => { idempotencyKey.current = ''; setStudentId(event.target.value); setAllocations({}) }} required><option value="">Choisir un enfant…</option>{children.data.map((item) => <option key={item.studentId} value={item.studentId}>{item.name} · {item.schoolName}</option>)}</select></div>
              <div className="grid gap-2"><Label htmlFor="payment-currency">Devise du paiement reçu</Label><select id="payment-currency" className="h-10 rounded-md border bg-background px-3 text-sm" value={currency} onChange={(event) => { idempotencyKey.current = ''; setCurrency(event.target.value as Currency) }}><option value="USD">USD</option><option value="CDF">CDF</option></select></div>
            </div>
          </section>
          {child.error ? <ErrorState error={child.error} onRetry={child.mutate} /> : !child.data ? <LoadingBlock rows={3} /> : (
            <section className="rounded-xl border bg-card p-4">
              <h2 className="font-semibold">Frais à payer</h2>
              <p className="mt-1 text-sm text-muted-foreground">Laissez une ligne vide pour ne pas l’inclure. Un montant inférieur au reste constitue un acompte.</p>
              {dueLines.length === 0 ? <EmptyState title="Aucun frais restant à payer" /> : <ul className="mt-3 divide-y">{dueLines.map((charge) => <li key={charge.id} className="grid gap-2 py-3 sm:grid-cols-[1fr_11rem_auto] sm:items-end"><div><p className="font-medium">{charge.label}{charge.installmentLabel ? ` · ${charge.installmentLabel}` : ''}</p><p className="text-xs text-muted-foreground">Reste : {formatMoney(charge.balance, charge.currency)}</p></div><div className="grid gap-1"><Label htmlFor={`charge-${charge.id}`}>Montant imputé ({charge.currency})</Label><Input id={`charge-${charge.id}`} type="number" min="0" max={charge.balance} step="0.01" value={allocations[charge.id] ?? ''} onChange={(event) => setAmount(charge.id, event.target.value, charge.balance)} /></div><Button type="button" variant="outline" size="sm" onClick={() => { idempotencyKey.current = ''; setAllocations((current) => ({ ...current, [charge.id]: charge.balance.toFixed(2) })) }}>Payer le solde</Button></li>)}</ul>}
              {selected.length > 0 && <div className="mt-4 rounded-lg bg-muted/50 p-3 text-sm"><p>Montant à demander à l’opérateur : <strong className="font-mono">{canEstimate ? formatMoney(displayedAmount, currency) : 'Taux indisponible'}</strong></p>{hasConversion && canEstimate && <p className="mt-1 text-xs text-muted-foreground">Taux appliqué par l’établissement aujourd’hui : 1 USD = {formatMoney(child.data.todayExchangeRate ?? 0, 'CDF')}.</p>}</div>}
            </section>
          )}
          <section className="grid gap-4 rounded-xl border bg-card p-4 sm:grid-cols-2">
            <div className="grid gap-2"><Label htmlFor="payment-operator">Opérateur</Label><select id="payment-operator" className="h-10 rounded-md border bg-background px-3 text-sm" value={operator} onChange={(event) => { idempotencyKey.current = ''; setOperator(event.target.value) }}><option value="ORANGE_MONEY">Orange Money</option><option value="MPESA">M-Pesa</option><option value="AIRTEL_MONEY">Airtel Money</option></select></div>
            <div className="grid gap-2"><Label htmlFor="payment-phone">Numéro payeur</Label><Input id="payment-phone" type="tel" placeholder="+243…" value={phone} onChange={(event) => { idempotencyKey.current = ''; setPhone(event.target.value) }} required /></div>
            {hasConversion && !canEstimate && <p className="text-sm text-destructive sm:col-span-2">L’établissement n’a pas encore enregistré le taux de change du jour. Il faut l’ajouter avant ce paiement croisé.</p>}
            <Button type="submit" disabled={pending || selected.length === 0 || !canEstimate} className="sm:col-span-2 sm:justify-self-end">{pending ? 'Préparation du paiement…' : `Continuer · ${formatMoney(displayedAmount, currency)}`}</Button>
          </section>
        </form>
      )}
    </RequirePermission>
  )
}

export default function ParentMobilePaymentPage() {
  return <Suspense fallback={<LoadingBlock rows={4} />}><PaymentForm /></Suspense>
}
