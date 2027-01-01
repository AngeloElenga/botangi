'use client'

import { useEffect, useState } from 'react'
import useSWR from 'swr'
import { Smartphone } from 'lucide-react'
import { PageHeader, Section } from '@/components/layout/page-header'
import { RequirePermission } from '@/components/layout/app-shell'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/common/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { specialFinanceService } from '@/features/finance/special-payments'
import { useAction, useSchool } from '@/lib/hooks/use-school'
import { formatDateTime, formatMoney } from '@/lib/utils/format'

export default function SchoolMobileMoneyPage() {
  const { schoolId, can } = useSchool()
  const settings = useSWR(schoolId ? ['school-mobile-settings', schoolId] : null, () => specialFinanceService.mobileSettings(schoolId))
  const transactions = useSWR(schoolId ? ['school-mobile-transactions', schoolId] : null, () => specialFinanceService.mobileTransactions(schoolId))
  const [mode, setMode] = useState<'COLLECTE_BOTANGI' | 'MARCHAND_ETABLISSEMENT'>('COLLECTE_BOTANGI')
  const [merchantId, setMerchantId] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [apiSecret, setApiSecret] = useState('')
  const { exec, pending } = useAction()

  useEffect(() => { if (settings.data) setMode(settings.data.settlementMode) }, [settings.data])

  const save = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void exec(async () => {
      await specialFinanceService.updateMobileSettings(schoolId, {
        settlement_mode: mode,
        ...(mode === 'MARCHAND_ETABLISSEMENT' ? { merchant_credentials: { merchant_id: merchantId, api_key: apiKey, api_secret: apiSecret } } : {}),
      })
      setMerchantId(''); setApiKey(''); setApiSecret('')
      await settings.mutate()
    }, { success: 'Le mode de règlement a été enregistré.', revalidate: ['school-mobile-settings'] })
  }

  return (
    <RequirePermission permission="finance.view">
      <PageHeader title="Paiements Mobile Money" description="Configurez le compte de règlement des frais scolaires et consultez le journal des transactions." />
      <Section title="Mode de règlement">
        {settings.error ? <ErrorState error={settings.error} onRetry={settings.mutate} /> : !settings.data ? <LoadingBlock rows={2} /> : (
          <form className="grid gap-4" onSubmit={save}>
            <p className="text-sm text-muted-foreground">Le mode de collecte Botangi est utilisé par défaut. Les identifiants marchands sont chiffrés côté Laravel et ne sont jamais renvoyés à l’écran.</p>
            <div className="grid gap-2"><Label htmlFor="settlement-mode">Destination des paiements</Label><select id="settlement-mode" className="h-10 max-w-xl rounded-md border bg-background px-3 text-sm" value={mode} onChange={(event) => setMode(event.target.value as typeof mode)} disabled={!can('finance.manage')}><option value="COLLECTE_BOTANGI">Compte de collecte Botangi (reversement à l’établissement)</option><option value="MARCHAND_ETABLISSEMENT">Compte marchand de l’établissement</option></select></div>
            {mode === 'MARCHAND_ETABLISSEMENT' && <div className="grid gap-3 rounded-lg border p-4 sm:grid-cols-3"><p className="text-sm text-muted-foreground sm:col-span-3">{settings.data.hasMerchantCredentials ? 'Les identifiants sont déjà enregistrés. Laissez les champs vides pour les conserver.' : 'Saisissez les identifiants fournis par votre opérateur ou agrégateur.'}</p><div className="grid gap-1"><Label htmlFor="merchant-id">Identifiant marchand</Label><Input id="merchant-id" value={merchantId} onChange={(event) => setMerchantId(event.target.value)} autoComplete="off" /></div><div className="grid gap-1"><Label htmlFor="merchant-key">Clé API</Label><Input id="merchant-key" type="password" value={apiKey} onChange={(event) => setApiKey(event.target.value)} autoComplete="new-password" /></div><div className="grid gap-1"><Label htmlFor="merchant-secret">Secret API</Label><Input id="merchant-secret" type="password" value={apiSecret} onChange={(event) => setApiSecret(event.target.value)} autoComplete="new-password" /></div></div>}
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm"><p className="font-medium">Passerelle actuelle : FakeGateway</p><p className="mt-1 text-muted-foreground">Elle permet de vérifier le parcours et le reçu en local/test. Aucun paiement réel n’est envoyé à un opérateur dans cette version.</p></div>
            {can('finance.manage') && <Button disabled={pending} className="justify-self-start">Enregistrer le mode</Button>}
          </form>
        )}
      </Section>
      <Section title="Journal Mobile Money scolaire">
        {transactions.error ? <ErrorState error={transactions.error} onRetry={transactions.mutate} /> : !transactions.data ? <LoadingBlock rows={3} /> : <><div className="mb-4 grid gap-3 sm:grid-cols-2"><div className="rounded-lg border bg-muted/30 p-3"><p className="text-xs text-muted-foreground">À reverser à l’établissement · USD</p><p className="mt-1 font-mono text-lg font-semibold">{formatMoney(transactions.data.remittanceBalance.USD, 'USD')}</p></div><div className="rounded-lg border bg-muted/30 p-3"><p className="text-xs text-muted-foreground">À reverser à l’établissement · CDF</p><p className="mt-1 font-mono text-lg font-semibold">{formatMoney(transactions.data.remittanceBalance.CDF, 'CDF')}</p></div></div>{transactions.data.items.length === 0 ? <EmptyState icon={Smartphone} title="Aucune transaction Mobile Money" /> : <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-sm"><thead><tr className="border-b text-left"><th className="p-2">Référence</th><th className="p-2">Élève</th><th className="p-2">Opérateur</th><th className="p-2 text-right">Montant</th><th className="p-2">Statut</th><th className="p-2">Reversement</th><th className="p-2">Date</th></tr></thead><tbody>{transactions.data.items.map((transaction) => <tr key={transaction.id} className="border-b"><td className="p-2 font-mono text-xs">{transaction.reference}</td><td className="p-2">{transaction.studentName}<span className="block text-xs text-muted-foreground">{transaction.matricule}</span></td><td className="p-2">{transaction.operator.replaceAll('_', ' ')}</td><td className="p-2 text-right font-mono">{formatMoney(transaction.amount, transaction.currency)}</td><td className="p-2">{transaction.status}{transaction.receiptNo && <span className="block font-mono text-xs">{transaction.receiptNo}</span>}</td><td className="p-2">{transaction.settlementMode === 'COLLECTE_BOTANGI' ? transaction.remittanceStatus : 'Compte école'}</td><td className="p-2">{formatDateTime(transaction.confirmedAt ?? transaction.createdAt)}</td></tr>)}</tbody></table></div>}</>}
      </Section>
    </RequirePermission>
  )
}
