import { apiClient } from '@/lib/api/client'
import { IS_DEMO } from '@/lib/config/env'
import type { EstablishmentLocationInput } from '@/features/geography/service'

export interface SubscriptionOffer {
  id: string
  code: string
  name: string
  description: string | null
  amount: string
  currency: 'USD' | 'CDF'
  billing_interval: string
  trial_days: number
}

interface ApiSubscriptionOffers {
  data: SubscriptionOffer[]
}

interface RegistrationResponse {
  message: string
  email: string
}

export const registrationService = {
  async offers(): Promise<SubscriptionOffer[]> {
    if (IS_DEMO) return []
    const response = await apiClient.get<ApiSubscriptionOffers>('/v1/subscription-plans')
    return response.data
  },

  async register(input: {
    name: string
    email: string
    phone: string
    password: string
    password_confirmation: string
    organization_name: string
    establishment_name: string
    plan_id: string
  } & EstablishmentLocationInput): Promise<RegistrationResponse> {
    if (IS_DEMO) {
      throw new Error('Le serveur Laravel n’est pas connecté. Configurez NEXT_PUBLIC_API_URL pour activer l’inscription.')
    }
    await apiClient.csrf()
    return apiClient.post<RegistrationResponse>('/v1/register', input)
  },
}
