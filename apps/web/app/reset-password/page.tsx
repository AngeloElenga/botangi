'use client'

import { Suspense, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { AuthLayout } from '@/components/auth/auth-layout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { authService } from '@/lib/auth/auth-service'

function ResetForm() {
  const params = useSearchParams()
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const pendingRef = useRef(false)
  const token = params.get('token') ?? ''
  const email = params.get('email') ?? ''

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (pendingRef.current) return
    if (password.length < 12) return setError('Le mot de passe doit contenir au moins 12 caractères.')
    if (password !== confirm) return setError('Les mots de passe ne correspondent pas.')
    pendingRef.current = true
    setPending(true)
    setError(null)
    try {
      await authService.resetPassword({ token, email, password })
      router.replace('/login?passwordReset=success')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Réinitialisation impossible.')
    } finally {
      pendingRef.current = false
      setPending(false)
    }
  }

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
