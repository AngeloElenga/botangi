import { Suspense } from 'react'
import type { Metadata } from 'next'
import { LoginForm } from '@/components/auth/login-form'
import { AuthLayout } from '@/components/auth/auth-layout'

export const metadata: Metadata = { title: 'Connexion' }

export default function LoginPage() {
  return (
    <AuthLayout title="Connexion" description="Accédez à votre espace BOTANGI avec votre adresse e-mail professionnelle ou parent.">
      <Suspense>
        <LoginForm />
      </Suspense>
    </AuthLayout>
  )
}
