'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import useSWR from 'swr'
import { Loader2 } from 'lucide-react'
import { ErrorState, LoadingBlock } from '@/components/common/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { apiClient } from '@/lib/api/client'
import { IS_DEMO } from '@/lib/config/env'
import { useAction } from '@/lib/hooks/use-school'

interface Offer {
  id: string
  name: string
  description: string | null
  amount: string
  currency: 'USD' | 'CDF'
  billing_interval: 'monthly' | 'yearly'
  trial_days: number
}

interface SubscriptionPayment {
  id: string
  status: string
  created_at: string | null
}

interface OrganizationSubscription {
  id: string
  establishment_id: string
  establishment_name: string
  plan: {
    id: string
    name: string
    amount: string
    currency: 'USD' | 'CDF'
    billing_interval: 'monthly' | 'yearly'
    trial_days: number
  }
  status: string
  trial_starts_at: string | null
  trial_ends_at: string | null
  current_period_ends_at: string | null
  payments: SubscriptionPayment[]
}

interface ApiList<T> { data: T[] }
interface CheckoutResponse {
  data: {
    id: string
    checkout_url: string
    amount_settled: string
    currency_settled: string
    exchange_rate: string
    exchange_rate_date: string | null
  }
}

const statusLabels: Record<string, string> = {
  pending_verification: 'En attente de confirmation du courriel',
  trialing: 'Essai gratuit en cours',
  pending_payment: 'En attente de paiement',
  active: 'Abonnement actif',
  expired: 'Expiré',
  cancelled: 'Annulé',
}

function money(amount: string | number, currency: string) {
  return new Intl.NumberFormat('fr-CD', { style: 'currency', currency, maximumFractionDigits: 0 }).format(Number(amount))
}

function date(value: string | null) {
  return value ? new Intl.DateTimeFormat('fr-CD', { dateStyle: 'medium' }).format(new Date(value)) : '—'
}

export function OrganizationSubscriptionView({ organizationId }: { organizationId: string }) {
  const router = useRouter()
  const subscriptions = useSWR<ApiList<OrganizationSubscription>>(
    ['organization-subscription', organizationId],
    () => apiClient.get(`/v1/organizations/${organizationId}/subscription`),
  )
  const offers = useSWR<ApiList<Offer>>(['public-subscription-offers'], () => apiClient.get('/v1/subscription-plans'))
  const [planChoices, setPlanChoices] = useState<Record<string, string>>({})
  const [phoneNumber, setPhoneNumber] = useState('')
  const [currency, setCurrency] = useState<'USD' | 'CDF'>('USD')
  const [paymentReturned, setPaymentReturned] = useState(false)
  const [paymentResult, setPaymentResult] = useState<string | null>(null)
  const [pendingEstablishment, setPendingEstablishment] = useState<string | null>(null)
  const actionRef = useRef(false)
  const { exec, pending } = useAction()

  useEffect(() => {
    const rows = subscriptions.data?.data ?? []
    setPlanChoices((current) => Object.fromEntries(rows.map((row) => [row.establishment_id, current[row.establishment_id] ?? row.plan.id])))
  }, [subscriptions.data])

  useEffect(() => {
    const query = new URLSearchParams(window.location.search)
    if (query.get('payment') !== 'return') return
    setPaymentReturned(true)
    const stored = window.sessionStorage.getItem('botangi.pending.subscription.payment')
    if (!stored) return

    let cancelled = false
    const checkPayment = async () => {
      let completed = false
      let messageSet = false
      try {
        const pendingPayment = JSON.parse(stored) as { establishmentId: string; paymentId: string }
        for (let attempt = 0; attempt < 8 && !cancelled; attempt += 1) {
          const response = await apiClient.get<{ data: { status: string } }>(
            `/v1/establishments/${pendingPayment.establishmentId}/subscription/payments/${pendingPayment.paymentId}`,
          )
          if (response.data.status === 'succeeded' || response.data.status === 'failed') {
            completed = true
            setPaymentResult(response.data.status === 'succeeded'
              ? 'Paiement confirmé par CinetPay. Votre abonnement est à jour.'
              : 'CinetPay indique que le paiement a échoué. Vous pouvez réessayer.')
            messageSet = true
            window.sessionStorage.removeItem('botangi.pending.subscription.payment')
            await subscriptions.mutate()
            break
          }
          await new Promise((resolve) => window.setTimeout(resolve, 2500))
        }
      } catch {
        setPaymentResult('La confirmation n’est pas encore disponible. Votre paiement reste en vérification; actualisez cette page dans un instant.')
        messageSet = true
      } finally {
        if (!cancelled && completed) router.replace('/organization/billing')
        if (!cancelled && !completed && !messageSet) {
          setPaymentResult('CinetPay traite encore le paiement. Actualisez cette page dans un instant pour vérifier son statut.')
        }
      }
    }
    void checkPayment()
    return () => { cancelled = true }
  }, [router, subscriptions.mutate])

  const saveOffer = async (establishmentId: string) => {
    const planId = planChoices[establishmentId]
    if (!planId) return
    await exec(async () => {
      await apiClient.csrf()
      return apiClient.post(`/v1/organizations/${organizationId}/subscription/plan`, {
        establishment_id: establishmentId,
        plan_id: planId,
      })
    }, { success: 'Offre mise à jour pour cet établissement.', revalidate: ['organization-subscription'] })
  }

  const checkout = async (establishmentId: string) => {
    if (actionRef.current) return
    actionRef.current = true
    setPendingEstablishment(establishmentId)
    try {
      const result = await exec(async () => {
        await apiClient.csrf()
        return apiClient.post<CheckoutResponse>(`/v1/establishments/${establishmentId}/subscription/payments`, {
          currency,
          phone_number: phoneNumber.trim(),
        })
      })
      if (result?.data) {
        window.sessionStorage.setItem('botangi.pending.subscription.payment', JSON.stringify({ establishmentId, paymentId: result.data.id }))
        window.location.assign(result.data.checkout_url)
      }
    } finally {
      actionRef.current = false
      setPendingEstablishment(null)
    }
  }

  if (IS_DEMO) {
    return <p className="rounded-xl border border-dashed p-5 text-sm text-muted-foreground">Les abonnements réels seront affichés lorsque l’API Laravel sera connectée. Les factures de démonstration ne correspondent pas à des paiements.</p>
  }
  if (subscriptions.error) return <ErrorState error={subscriptions.error} onRetry={() => void subscriptions.mutate()} />
  if (subscriptions.isLoading || offers.isLoading) return <LoadingBlock rows={3} />
  if (offers.error) return <ErrorState error={offers.error} onRetry={() => void offers.mutate()} />

  const rows = subscriptions.data?.data ?? []
  const availableOffers = offers.data?.data ?? []

  if (rows.length === 0) {
    return <p className="rounded-xl border border-dashed p-5 text-sm text-muted-foreground">Aucun abonnement n’est associé à cette organisation. Contactez BOTANGI pour vérifier l’inscription de l’établissement.</p>
  }

  return (
    <div className="flex flex-col gap-4">
      {paymentReturned && (
        <p role="status" className="rounded-lg border bg-muted/40 p-3 text-sm">{paymentResult ?? 'CinetPay a renvoyé votre navigateur. BOTANGI vérifie le paiement auprès du prestataire avant de confirmer l’abonnement.'}</p>
      )}
      {rows.map((subscription) => {
        const canPay = Number(subscription.plan.amount) > 0 && subscription.status !== 'pending_verification'
        return (
          <article key={subscription.id} className="flex flex-col gap-4 rounded-xl border bg-card p-4 md:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><h2 className="font-semibold">{subscription.establishment_name}</h2><p className="text-sm text-muted-foreground">{statusLabels[subscription.status] ?? subscription.status}</p></div>
              <div className="text-right"><p className="font-semibold">{subscription.plan.name}</p><p className="text-sm text-muted-foreground">{money(subscription.plan.amount, subscription.plan.currency)} / {subscription.plan.billing_interval === 'monthly' ? 'mois' : 'an'}</p></div>
            </div>
            {subscription.status === 'trialing' && <p className="text-sm text-muted-foreground">Essai actif jusqu’au {date(subscription.trial_ends_at)}. Aucune carte n’a été demandée.</p>}
            {subscription.status === 'active' && <p className="text-sm text-muted-foreground">Prochaine échéance : {date(subscription.current_period_ends_at)}.</p>}

            <div className="grid gap-3 border-t pt-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
              <div className="flex flex-col gap-2">
                <Label htmlFor={`offer-${subscription.id}`}>Offre de cet établissement</Label>
                <Select value={planChoices[subscription.establishment_id] ?? subscription.plan.id} onValueChange={(value) => setPlanChoices((current) => ({ ...current, [subscription.establishment_id]: value }))} disabled={pending}>
                  <SelectTrigger id={`offer-${subscription.id}`}><SelectValue /></SelectTrigger>
                  <SelectContent>{availableOffers.map((offer) => <SelectItem key={offer.id} value={offer.id}>{offer.name} · {money(offer.amount, offer.currency)} / {offer.billing_interval === 'monthly' ? 'mois' : 'an'} · {offer.trial_days} jours d’essai</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <Button variant="outline" disabled={pending || planChoices[subscription.establishment_id] === undefined || planChoices[subscription.establishment_id] === subscription.plan.id} onClick={() => void saveOffer(subscription.establishment_id)}>Enregistrer l’offre</Button>
            </div>

            {canPay && (
              <div className="grid gap-3 border-t pt-4 sm:grid-cols-[minmax(0,1fr)_180px_auto] sm:items-end">
                <div className="flex flex-col gap-2"><Label htmlFor={`phone-${subscription.id}`}>Téléphone de paiement</Label><Input id={`phone-${subscription.id}`} type="tel" value={phoneNumber} onChange={(event) => setPhoneNumber(event.target.value)} placeholder="+243…" autoComplete="tel" /></div>
                <div className="flex flex-col gap-2"><Label htmlFor={`currency-${subscription.id}`}>Devise à régler</Label><Select value={currency} onValueChange={(value) => setCurrency(value as 'USD' | 'CDF')}><SelectTrigger id={`currency-${subscription.id}`}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="USD">USD</SelectItem><SelectItem value="CDF">CDF</SelectItem></SelectContent></Select></div>
                <Button disabled={pending || !/^\+[1-9][0-9]{7,14}$/.test(phoneNumber.trim())} onClick={() => void checkout(subscription.establishment_id)}>
                  {pendingEstablishment === subscription.establishment_id && <Loader2 className="animate-spin" />}
                  Payer par CinetPay
                </Button>
              </div>
            )}
            <p className="text-xs text-muted-foreground">Les règlements Botangi sont distincts des frais scolaires. En cas de conversion, le taux de change plateforme est figé sur l’opération.</p>
          </article>
        )
      })}
    </div>
  )
}
