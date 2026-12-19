'use client'

import { Suspense, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { AuthLayout } from '@/components/auth/auth-layout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { authService } from '@/lib/auth/auth-service'

function AcceptInvitationForm() {
  const router = useRouter()
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const pendingRef = useRef(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (pendingRef.current) return
    if (password.length < 12) return setError('Le mot de passe doit contenir au moins 12 caractères.')
    if (password !== confirmation) return setError('Les mots de passe ne correspondent pas.')

    pendingRef.current = true
    setPending(true)
    setError(null)
    try {
      await authService.acceptInvitation({ phone, code, password })
      router.replace('/login?invitation=success')
    } catch (exception) {
      setError(exception instanceof Error ? exception.message : 'Impossible de confirmer l’invitation.')
    } finally {
      pendingRef.current = false
      setPending(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <div className="flex flex-col gap-2">
        <Label htmlFor="invitation-phone">Téléphone de l’invitation</Label>
        <Input id="invitation-phone" type="tel" autoComplete="tel" placeholder="+243812345678" value={phone} onChange={(event) => setPhone(event.target.value)} required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="invitation-code">Code reçu par SMS ou remis en personne</Label>
        <Input id="invitation-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="invitation-password">Créer un mot de passe</Label>
        <Input id="invitation-password" type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="invitation-confirmation">Confirmer le mot de passe</Label>
        <Input id="invitation-confirmation" type="password" autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required />
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" disabled={pending || code.length !== 6}>
        {pending && <Loader2 className="animate-spin" />}
        Confirmer l’invitation
      </Button>
    </form>
  )
}

export default function AcceptInvitationPage() {
  return (
    <AuthLayout title="Accepter une invitation" description="Saisissez le code reçu par SMS ou remis par le responsable, puis choisissez votre mot de passe.">
      <Suspense>
        <AcceptInvitationForm />
      </Suspense>
    </AuthLayout>
  )
}
