'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Eye, EyeOff, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth, spaceHome, type Space } from '@/lib/auth/auth-context'
import { authService } from '@/lib/auth/auth-service'
import { IS_DEMO } from '@/lib/config/env'

function homeFor(memberships: { scope: string }[], schools: number): string {
  const scopes = new Set(memberships.map((m) => m.scope))
  const order: Space[] = ['platform', 'organization', 'school', 'parent']
  const first = order.find((s) => (s === 'school' ? schools > 0 : scopes.has(s === 'parent' ? 'guardian' : s)))
  return first ? spaceHome(first) : '/login'
}

export function LoginForm() {
  const { login, status, defaultHref } = useAuth()
  const router = useRouter()
  const params = useSearchParams()
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const pendingRef = useRef(false)
  const passwordReset = params.get('passwordReset') === 'success'
  const emailVerified = params.get('verified') === 'success'
  const invitationAccepted = params.get('invitation') === 'success'

  useEffect(() => {
    if (status === 'authenticated') router.replace(params.get('next') || defaultHref)
  }, [status, defaultHref, params, router])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (pendingRef.current) return
    setError(null)
    if (!identifier.trim() || !password) {
      setError('Renseignez votre e-mail ou téléphone et votre mot de passe.')
      return
    }
    pendingRef.current = true
    setPending(true)
    try {
      const session = await login(identifier, password)
      const next = params.get('next')
      router.replace(next && next.startsWith('/') ? next : homeFor(session.user.memberships, session.schools.length))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connexion impossible.')
    } finally {
      pendingRef.current = false
      setPending(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {passwordReset && (
        <p role="status" className="rounded-md border border-success/30 bg-success/10 px-3 py-2 text-sm text-success">
          Votre mot de passe a été réinitialisé. Vous pouvez maintenant vous connecter.
        </p>
      )}
      {emailVerified && (
        <p role="status" className="rounded-md border border-success/30 bg-success/10 px-3 py-2 text-sm text-success">
          Adresse confirmée. Vous pouvez vous connecter; votre période d’essai a démarré.
        </p>
      )}
      {invitationAccepted && (
        <p role="status" className="rounded-md border border-success/30 bg-success/10 px-3 py-2 text-sm text-success">
          Invitation confirmée. Vous pouvez vous connecter avec votre téléphone et votre nouveau mot de passe.
        </p>
      )}
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <div className="flex flex-col gap-2">
          <Label htmlFor="email">E-mail ou téléphone</Label>
          <Input id="email" type="text" inputMode="email" autoComplete="username" value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="nom@exemple.cd ou +243…" aria-invalid={!!error} />
        </div>
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Mot de passe</Label>
            <Link href="/forgot-password" className="text-xs text-primary hover:underline">Mot de passe oublié ?</Link>
          </div>
          <div className="relative">
            <Input id="password" type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="pr-10" aria-invalid={!!error} />
            <button type="button" disabled={pending} onClick={() => setShow((v) => !v)} className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground" aria-label={show ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}>
              {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </div>
        {error && <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          Se connecter
        </Button>
      </form>

      {IS_DEMO && <DemoAccounts disabled={pending} onPick={(mail) => { setIdentifier(mail); setPassword(authService.demoPassword); setError(null) }} />}
    </div>
  )
}

function DemoAccounts({ disabled, onPick }: { disabled: boolean; onPick: (email: string) => void }) {
  const accounts = authService.demoAccounts()
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-dashed bg-muted/40 p-4">
      <div className="flex flex-col gap-0.5">
        <p className="text-sm font-medium">Mode démonstration</p>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Données fictives isolées. Mot de passe commun : <span className="font-mono text-foreground">{authService.demoPassword}</span>
        </p>
      </div>
      <ul className="flex max-h-56 flex-col gap-1 overflow-y-auto">
        {accounts.map((a) => (
          <li key={a.email}>
            <button type="button" disabled={disabled} onClick={() => onPick(a.email)} className="flex w-full items-center justify-between gap-3 rounded-md px-2 py-1.5 text-left text-sm hover:bg-background">
              <span className="flex min-w-0 flex-col">
                <span className="truncate font-medium">{a.name}</span>
                <span className="truncate font-mono text-xs text-muted-foreground">{a.email}</span>
              </span>
              <span className="shrink-0 text-xs text-muted-foreground">{a.role}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
