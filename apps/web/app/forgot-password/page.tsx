'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import { Loader2, MailCheck } from 'lucide-react'
import { AuthLayout } from '@/components/auth/auth-layout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { authService } from '@/lib/auth/auth-service'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [pending, setPending] = useState(false)
  const pendingRef = useRef(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (pendingRef.current) return
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError('Adresse e-mail invalide.')
    pendingRef.current = true
    setPending(true)
    setError(null)
    try {
      await authService.forgotPassword(email)
      setSent(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Envoi impossible.')
    } finally {
      pendingRef.current = false
      setPending(false)
    }
  }

  return (
    <AuthLayout title="Mot de passe oublié" description="Saisissez votre adresse e-mail : si un compte existe, un lien de réinitialisation vous sera envoyé.">
      {sent ? (
        <div className="flex flex-col gap-4 rounded-xl border bg-card p-5">
          <MailCheck className="size-6 text-success" />
          <p className="text-sm leading-relaxed">Si un compte correspond à <strong>{email}</strong>, vous recevrez un lien valable 60 minutes.</p>
          <Button variant="outline" nativeButton={false} render={<Link href="/login" />}>Retour à la connexion</Button>
        </div>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-2">
            <Label htmlFor="email">Adresse e-mail</Label>
            <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!error} />
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" />}Envoyer le lien</Button>
          <Link href="/login" className="text-center text-sm text-muted-foreground hover:text-foreground">Retour à la connexion</Link>
        </form>
      )}
    </AuthLayout>
  )
}
