'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { IS_DEMO } from '@/lib/config/env'
import { registrationService, type SubscriptionOffer } from '@/features/auth/registration-service'
import { EstablishmentLocationFields } from '@/components/common/establishment-location-fields'
import { emptyEstablishmentLocationDraft, toEstablishmentLocationInput, type EstablishmentLocationDraft } from '@/features/geography/service'

function priceFor(offer: SubscriptionOffer): string {
  return new Intl.NumberFormat('fr-CD', {
    style: 'currency',
    currency: offer.currency,
    maximumFractionDigits: 0,
  }).format(Number(offer.amount))
}

export function RegistrationForm() {
  const [offers, setOffers] = useState<SubscriptionOffer[]>([])
  const [offerId, setOfferId] = useState('')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [organizationName, setOrganizationName] = useState('')
  const [establishmentName, setEstablishmentName] = useState('')
  const [location, setLocation] = useState<EstablishmentLocationDraft>(emptyEstablishmentLocationDraft)
  const [password, setPassword] = useState('')
  const [passwordConfirmation, setPasswordConfirmation] = useState('')
  const [pending, setPending] = useState(false)
  const [loadingOffers, setLoadingOffers] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [successEmail, setSuccessEmail] = useState<string | null>(null)
  const pendingRef = useRef(false)
  const selectedOffer = offers.find((offer) => offer.id === offerId)

  useEffect(() => {
    let cancelled = false
    registrationService.offers()
      .then((availableOffers) => {
        if (cancelled) return
        setOffers(availableOffers)
        setOfferId(availableOffers[0]?.id ?? '')
      })
      .catch((cause) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : 'Les offres sont temporairement indisponibles.')
      })
      .finally(() => !cancelled && setLoadingOffers(false))
    return () => { cancelled = true }
  }, [])

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (pendingRef.current) return
    setError(null)
    if (password !== passwordConfirmation) {
      setError('Les deux mots de passe ne correspondent pas.')
      return
    }
    pendingRef.current = true
    setPending(true)
    try {
      await registrationService.register({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        organization_name: organizationName.trim(),
        establishment_name: establishmentName.trim(),
        ...toEstablishmentLocationInput(location),
        password,
        password_confirmation: passwordConfirmation,
        plan_id: offerId,
      })
      setSuccessEmail(email.trim())
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Impossible de créer votre espace pour le moment.')
    } finally {
      pendingRef.current = false
      setPending(false)
    }
  }

  if (successEmail) {
    return (
      <div className="flex flex-col gap-4 rounded-xl border border-success/30 bg-success/5 p-5">
        <h2 className="font-semibold">Confirmez votre adresse e-mail</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Un lien de confirmation a été envoyé à <span className="font-medium text-foreground">{successEmail}</span>.
          Votre essai gratuit de {selectedOffer?.trial_days ?? 14} jours commencera après cette confirmation. Aucune carte bancaire n’est demandée.
        </p>
        <Link href="/login" className="inline-flex h-8 items-center justify-center rounded-lg border border-border px-3 text-sm font-medium hover:bg-muted">Retour à la connexion</Link>
      </div>

    )
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
      {IS_DEMO && (
        <p className="rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-sm text-warning-foreground">
          Le mode démonstration ne crée pas de vrais comptes. Connectez l’API Laravel pour activer cette inscription.
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="registration-name">Votre nom complet</Label>
          <Input id="registration-name" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} required />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="registration-email">Adresse e-mail</Label>
          <Input id="registration-email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="registration-phone">Téléphone du propriétaire</Label>
          <Input id="registration-phone" type="tel" autoComplete="tel" placeholder="Ex. +243…" value={phone} onChange={(event) => setPhone(event.target.value)} required maxLength={18} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="organization-name">Organisation ou réseau</Label>
          <Input id="organization-name" value={organizationName} onChange={(event) => setOrganizationName(event.target.value)} placeholder="Ex. Groupe scolaire…" required />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="establishment-name">Premier établissement</Label>
          <Input id="establishment-name" value={establishmentName} onChange={(event) => setEstablishmentName(event.target.value)} placeholder="Ex. Institut…" required />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="registration-password">Mot de passe (12 caractères minimum)</Label>
          <Input id="registration-password" type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={12} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="registration-password-confirmation">Confirmer le mot de passe</Label>
          <Input id="registration-password-confirmation" type="password" autoComplete="new-password" value={passwordConfirmation} onChange={(event) => setPasswordConfirmation(event.target.value)} required minLength={12} />
        </div>
      </div>

      <EstablishmentLocationFields value={location} onChange={setLocation} />

      <div className="flex flex-col gap-2">
        <Label htmlFor="registration-offer">Offre de départ</Label>
        <Select value={offerId} onValueChange={(value) => setOfferId(value ?? '')} disabled={loadingOffers || offers.length === 0}>
          <SelectTrigger id="registration-offer"><SelectValue placeholder={loadingOffers ? 'Chargement des offres…' : 'Choisir une offre'} /></SelectTrigger>
          <SelectContent>
            {offers.map((offer) => (
              <SelectItem key={offer.id} value={offer.id}>
                {offer.name} · {offer.trial_days} jours gratuits{Number(offer.amount) > 0 ? ` puis ${priceFor(offer)} / ${offer.billing_interval === 'monthly' ? 'mois' : 'an'}` : ''}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {offers.find((offer) => offer.id === offerId)?.description && (
          <p className="text-xs text-muted-foreground">{offers.find((offer) => offer.id === offerId)?.description}</p>
        )}
        <p className="text-xs text-muted-foreground">La durée affichée dans l’offre est sans carte bancaire. L’abonnement est facturé par établissement.</p>
      </div>

      {error && <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
      <Button type="submit" disabled={pending || loadingOffers || offers.length === 0 || IS_DEMO}>
        {pending && <Loader2 className="animate-spin" />}
        Créer mon espace et démarrer l’essai
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        En créant un espace, vous confirmez être autorisé à représenter cette organisation.{' '}
        <Link href="/login" className="font-medium text-primary hover:underline">J’ai déjà un compte</Link>
      </p>
    </form>
  )
}
