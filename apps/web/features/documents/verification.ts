import { apiClient } from '@/lib/api/client'

export interface VerifiedDocument {
  authentic: boolean
  document_type: 'RECU_SCOLAIRE' | 'DEROGATION' | 'BON_SORTIE_CAISSE'
  reference: string
  establishment_name: string
  status: string
  issued_at: string | null
  student_name?: string
  beneficiary_name?: string
  description?: string
  student_matricule?: string | null
  amount?: number
  currency?: string
  amount_applied?: number
  currency_applied?: string
  cashbox_name?: string
  valid_until?: string | null
}

export const documentVerificationService = {
  verify: async ({ token, path }: { token?: string; path?: string }): Promise<VerifiedDocument> => {
    if (token) {
      if (!/^[rde]\.[1-9]\d*\.[A-Za-z0-9_-]{22}$/.test(token)) {
        throw new Error('Le code de vérification du document est invalide.')
      }
      const response = await apiClient.get<{ data: VerifiedDocument }>(`/v1/documents/check/${encodeURIComponent(token)}`)
      return response.data
    }

    if (!path?.startsWith('/api/v1/documents/verify/')) {
      throw new Error('Le lien de vérification du document est invalide.')
    }

    const response = await apiClient.get<{ data: VerifiedDocument }>(path.slice('/api'.length))
    return response.data
  },
}
