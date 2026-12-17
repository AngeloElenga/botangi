import { Suspense } from 'react'
import type { Metadata } from 'next'
import { LoginForm } from '@/components/auth/login-form'
import { AuthLayout } from '@/components/auth/auth-layout'
import Link from 'next/link'

export const metadata: Metadata = { title: 'Connexion' }

export default function LoginPage() {
  return (
    <AuthLayout title="Connexion" description="Accédez à votre espace BOTANGI avec votre adresse e-mail professionnelle ou parent.">
      <Suspense>
      <LoginForm />
      <p className="text-center text-sm text-muted-foreground">
        Vous représentez un établissement ?{' '}
        <Link href="/register" className="font-medium text-primary hover:underline">Créer votre espace</Link>
      </p>
      </Suspense>
    </AuthLayout>
  )
}
