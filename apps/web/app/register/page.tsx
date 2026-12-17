import type { Metadata } from 'next'
import { AuthLayout } from '@/components/auth/auth-layout'
import { RegistrationForm } from '@/components/auth/registration-form'

export const metadata: Metadata = { title: 'Créer un espace établissement' }

export default function RegistrationPage() {
  return (
    <AuthLayout
      wide
      title="Créer votre espace BOTANGI"
      description="Inscrivez votre organisation et son premier établissement. La durée d’essai indiquée dans l’offre commence après confirmation de votre adresse e-mail, sans carte bancaire."
    >
      <RegistrationForm />
    </AuthLayout>
  )
}
