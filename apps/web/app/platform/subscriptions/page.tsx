'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { Check, Pencil, Plus, X } from 'lucide-react'
import { PageHeader, Section } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { ErrorState, LoadingBlock } from '@/components/common/states'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { apiClient } from '@/lib/api/client'
import { IS_DEMO } from '@/lib/config/env'
import { useAction } from '@/lib/hooks/use-school'
import { revalidate } from '@/lib/api/run'

interface Plan {
  id: string
  code: string
  name: string
  description: string | null
  amount: string
  currency: 'USD' | 'CDF'
  billing_interval: 'monthly' | 'yearly'
  trial_days: number
  is_active: boolean
}

interface ExchangeRate {
  id: string
  effective_date: string
  cdf_per_usd: string
}

interface SubscriptionRow {
  id: string
  establishment_name: string
  organization_name: string
  plan_name: string
  plan_amount: string
  plan_currency: string
  billing_interval: string
  status: string
  trial_ends_at: string | null
  current_period_ends_at: string | null
}

interface ApiList<T> { data: T[] }

const freshPlan = () => ({
  code: '',
  name: '',
  description: '',
  amount: '0',
  currency: 'USD' as 'USD' | 'CDF',
  billing_interval: 'yearly' as 'monthly' | 'yearly',
  trial_days: '14',
  is_active: true,
})

function formattedMoney(amount: string | number, currency: string) {
  return new Intl.NumberFormat('fr-CD', { style: 'currency', currency, maximumFractionDigits: 0 }).format(Number(amount))
}

function formattedDate(value: string | null) {
  if (!value) return '—'
  return new Intl.DateTimeFormat('fr-CD', { dateStyle: 'medium' }).format(new Date(value))
}

export default function SubscriptionsPage() {
  const [form, setForm] = useState(freshPlan())
  const [editingId, setEditingId] = useState<string | null>(null)
  const [rateDate, setRateDate] = useState(() => new Intl.DateTimeFormat('en-CA').format(new Date()))
  const [rateValue, setRateValue] = useState('')
  const plans = useSWR<ApiList<Plan>>(['botangi-plans'], () => apiClient.get('/v1/platform/subscription-plans'))
  const rates = useSWR<ApiList<ExchangeRate>>(['botangi-rates'], () => apiClient.get('/v1/platform/exchange-rates'))
  const subscriptions = useSWR<ApiList<SubscriptionRow>>(['botangi-subscriptions'], () => apiClient.get('/v1/platform/establishment-subscriptions'))
  const { exec, pending } = useAction()

  const savePlan = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const saved = await exec(async () => {
      await apiClient.csrf()
      const payload = {
        ...form,
        amount: Number(form.amount),
        trial_days: Number(form.trial_days),
      }
      return editingId
        ? apiClient.patch(`/v1/platform/subscription-plans/${editingId}`, payload)
        : apiClient.post('/v1/platform/subscription-plans', payload)
    }, { success: editingId ? 'Offre mise à jour.' : 'Offre créée.', revalidate: ['botangi-plans', 'botangi-subscriptions'] })
    if (saved) {
      setForm(freshPlan())
      setEditingId(null)
    }
  }

  const saveRate = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const saved = await exec(async () => {
      await apiClient.csrf()
      return apiClient.post('/v1/platform/exchange-rates', { effective_date: rateDate, cdf_per_usd: rateValue })
    }, { success: 'Taux plateforme enregistré.', revalidate: ['botangi-rates'] })
    if (saved) setRateValue('')
  }

  const startEditing = (plan: Plan) => {
    setEditingId(plan.id)
    setForm({
      code: plan.code,
      name: plan.name,
      description: plan.description ?? '',
      amount: String(Number(plan.amount)),
      currency: plan.currency,
      billing_interval: plan.billing_interval,
      trial_days: String(plan.trial_days),
      is_active: plan.is_active,
    })
    void revalidate('botangi-plans')
  }

  return (
    <RequirePermission permission="platform.subscriptions.manage">
      <PageHeader title="Offres et abonnements BOTANGI" description="Configurez les offres, la durée d’essai sans carte, le taux de change de la plateforme et suivez les abonnements par établissement." />
      {IS_DEMO ? (
        <div className="rounded-xl border border-dashed p-5 text-sm text-muted-foreground">
          La configuration réelle des offres et du taux nécessite une connexion à l’API Laravel. Les prix affichés en mode démonstration ne sont pas des tarifs BOTANGI.
        </div>
      ) : (
        <>
          <div className="grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
            <Section title={editingId ? 'Modifier une offre' : 'Créer une offre'} description="Les prix en ligne sont entiers : 0 pour une offre gratuite ou au moins 100 unités pour être accepté par CinetPay.">
              <form onSubmit={savePlan} className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-2"><Label htmlFor="plan-code">Code interne</Label><Input id="plan-code" required pattern="[A-Za-z0-9_-]+" value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value })} placeholder="essentiel" /></div>
                <div className="flex flex-col gap-2"><Label htmlFor="plan-name">Nom de l’offre</Label><Input id="plan-name" required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></div>
                <div className="flex flex-col gap-2"><Label htmlFor="plan-amount">Prix (entier)</Label><Input id="plan-amount" type="number" min="0" max="2500000" step="1" required value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} /></div>
                <div className="flex flex-col gap-2"><Label>Devise de l’offre</Label><Select value={form.currency} onValueChange={(currency) => setForm({ ...form, currency: currency as 'USD' | 'CDF' })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="USD">USD</SelectItem><SelectItem value="CDF">CDF</SelectItem></SelectContent></Select></div>
                <div className="flex flex-col gap-2"><Label>Facturation</Label><Select value={form.billing_interval} onValueChange={(billing_interval) => setForm({ ...form, billing_interval: billing_interval as 'monthly' | 'yearly' })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="monthly">Par mois</SelectItem><SelectItem value="yearly">Par an</SelectItem></SelectContent></Select></div>
                <div className="flex flex-col gap-2"><Label htmlFor="plan-trial">Essai gratuit (jours)</Label><Input id="plan-trial" type="number" min="0" max="90" step="1" required value={form.trial_days} onChange={(event) => setForm({ ...form, trial_days: event.target.value })} /></div>
                <div className="flex flex-col gap-2 sm:col-span-2"><Label htmlFor="plan-description">Description affichée à l’inscription</Label><Textarea id="plan-description" maxLength={1000} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></div>
                <label className="flex items-center gap-2 text-sm sm:col-span-2"><Checkbox checked={form.is_active} onCheckedChange={(checked) => setForm({ ...form, is_active: checked === true })} />Offre disponible aux nouvelles inscriptions</label>
                <div className="flex flex-wrap gap-2 sm:col-span-2">
                  <Button type="submit" disabled={pending}>{pending ? 'Enregistrement…' : editingId ? 'Enregistrer les changements' : <><Plus />Créer l’offre</>}</Button>
                  {editingId && <Button type="button" variant="outline" disabled={pending} onClick={() => { setForm(freshPlan()); setEditingId(null) }}><X />Annuler la modification</Button>}
                </div>
              </form>
            </Section>

            <Section title="Taux de change BOTANGI" description="Ce taux s’applique uniquement aux paiements d’abonnement de la plateforme. Chaque paiement conserve son taux et sa date.">
              <form onSubmit={saveRate} className="flex flex-col gap-4">
                <div className="flex flex-col gap-2"><Label htmlFor="rate-date">Date d’application</Label><Input id="rate-date" type="date" max={new Intl.DateTimeFormat('en-CA').format(new Date())} required value={rateDate} onChange={(event) => setRateDate(event.target.value)} /></div>
                <div className="flex flex-col gap-2"><Label htmlFor="rate-value">1 USD en CDF</Label><Input id="rate-value" type="number" min="0.000001" step="0.000001" required value={rateValue} onChange={(event) => setRateValue(event.target.value)} placeholder="Ex. 2850.000000" /></div>
                <Button type="submit" disabled={pending || !rateValue}>Enregistrer le taux du jour</Button>
              </form>
              {rates.error ? <ErrorState error={rates.error} onRetry={() => void rates.mutate()} /> : rates.isLoading ? <LoadingBlock rows={2} /> : (
                <div className="mt-3 overflow-x-auto rounded-lg border">
                  <table className="w-full min-w-[360px] text-left text-sm">
                    <thead className="bg-muted/50 text-xs text-muted-foreground"><tr><th className="px-3 py-2">Date</th><th className="px-3 py-2">CDF pour 1 USD</th></tr></thead>
                    <tbody>{(rates.data?.data ?? []).slice(0, 5).map((rate) => <tr key={rate.id} className="border-t"><td className="px-3 py-2">{formattedDate(rate.effective_date)}</td><td className="px-3 py-2 font-mono">{Number(rate.cdf_per_usd).toLocaleString('fr-CD', { minimumFractionDigits: 2, maximumFractionDigits: 6 })}</td></tr>)}</tbody>
                  </table>
                </div>
              )}
            </Section>
          </div>

          <Section title="Offres BOTANGI" description="L’essai est associé à l’établissement et commence à la confirmation du courriel du responsable.">
            {plans.error ? <ErrorState error={plans.error} onRetry={() => void plans.mutate()} /> : plans.isLoading ? <LoadingBlock rows={3} /> : (
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {(plans.data?.data ?? []).map((plan) => (
                  <article key={plan.id} className="flex flex-col gap-3 rounded-xl border p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div><h3 className="font-semibold">{plan.name}</h3><p className="text-xs text-muted-foreground">{plan.code}</p></div>
                      <Button size="sm" variant="outline" disabled={pending} onClick={() => startEditing(plan)}><Pencil />Modifier</Button>
                    </div>
                    <p className="text-xl font-semibold">{formattedMoney(plan.amount, plan.currency)}<span className="text-sm font-normal text-muted-foreground"> / {plan.billing_interval === 'monthly' ? 'mois' : 'an'}</span></p>
                    <p className="text-sm text-muted-foreground">{plan.trial_days} jours d’essai · {plan.is_active ? 'Disponible' : 'Désactivée'}</p>
                    {plan.description && <p className="text-sm text-muted-foreground">{plan.description}</p>}
                  </article>
                ))}
              </div>
            )}
          </Section>

          <Section title="Abonnements par établissement" description="L’essai et la facturation sont suivis séparément pour chaque établissement.">
            {subscriptions.error ? <ErrorState error={subscriptions.error} onRetry={() => void subscriptions.mutate()} /> : subscriptions.isLoading ? <LoadingBlock rows={3} /> : (subscriptions.data?.data.length ?? 0) === 0 ? <p className="text-sm text-muted-foreground">Aucun abonnement n’a encore été créé.</p> : (
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="bg-muted/50 text-xs text-muted-foreground"><tr><th className="px-3 py-2">Établissement</th><th className="px-3 py-2">Organisation</th><th className="px-3 py-2">Offre</th><th className="px-3 py-2">Statut</th><th className="px-3 py-2">Échéance</th></tr></thead>
                  <tbody>{subscriptions.data?.data.map((subscription) => <tr key={subscription.id} className="border-t"><td className="px-3 py-2 font-medium">{subscription.establishment_name}</td><td className="px-3 py-2">{subscription.organization_name}</td><td className="px-3 py-2">{subscription.plan_name} · {formattedMoney(subscription.plan_amount, subscription.plan_currency)} / {subscription.billing_interval === 'monthly' ? 'mois' : 'an'}</td><td className="px-3 py-2"><span className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs"><Check className="size-3" />{subscription.status}</span></td><td className="px-3 py-2">{formattedDate(subscription.trial_ends_at ?? subscription.current_period_ends_at)}</td></tr>)}</tbody>
                </table>
              </div>
            )}
          </Section>
        </>
      )}
    </RequirePermission>
  )
}
