'use client'

import { Suspense, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { AuthLayout } from '@/components/auth/auth-layout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { authService } from '@/lib/auth/auth-service'

function ResetForm() {
  const params = useSearchParams()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [done, setDone] = useState(false)
  const token = params.get('token') ?? ''
  const email = params.get('email') ?? ''

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (password.length < 12) return setError('Le mot de passe doit contenir au moins 12 caractères.')
    if (password !== confirm) return setError('Les mots de passe ne correspondent pas.')
    setPending(true)
    setError(null)
    try {
      await authService.resetPassword({ token, email, password })
      setDone(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Réinitialisation impossible.')
    } finally {
      setPending(false)
    }
  }

  if (done)
    return (
      <div className="flex flex-col gap-4">
        <p className="text-sm">Votre mot de passe a été mis à jour.</p>
        <Button nativeButton={false} render={<Link href="/login" />}>Se connecter</Button>
      </div>
    )

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <div className="flex flex-col gap-2">
        <Label htmlFor="pw">Nouveau mot de passe</Label>
        <Input id="pw" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="pw2">Confirmation</Label>
        <Input id="pw2" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" />}Enregistrer</Button>
    </form>
  )
}

export default function ResetPasswordPage() {
  return (
    <AuthLayout title="Nouveau mot de passe" description="Choisissez un mot de passe d'au moins 12 caractères.">
      <Suspense>
        <ResetForm />
      </Suspense>
    </AuthLayout>
  )
}
