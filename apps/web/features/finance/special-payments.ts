import { apiClient } from '@/lib/api/client'

export type DerogationStatus = 'EN_ATTENTE' | 'APPROUVEE' | 'REFUSEE' | 'EXPIREE' | 'HONOREE'
export interface SchoolDerogation {
  id: string
  studentEnrollmentId: string
  studentId: string
  studentName: string
  studentMatricule?: string
  requester?: string
  requestChannel: string
  subject: string
  reason: string
  promisedPaymentDate?: string
  approvedExpiryDate?: string
  status: DerogationStatus
  reviewer?: string
  reviewedAt?: string
  decisionComment?: string
  createdAt: string
}

export interface SchoolMobileSettings {
  settlementMode: 'COLLECTE_BOTANGI' | 'MARCHAND_ETABLISSEMENT'
  gatewayDriver: string
  hasMerchantCredentials: boolean
}

export interface SchoolMobileTransaction {
  id: string
  reference: string
  studentName: string
  matricule?: string
  operator: string
  payerPhone: string
  amount: number
  currency: 'USD' | 'CDF'
  settlementMode: string
  status: string
  remittanceStatus: string
  receiptNo?: string
  createdAt: string
  confirmedAt?: string
}

export interface MobileRemittanceBalance { USD: number; CDF: number }

interface ApiDerogation {
  id: string
  student_enrollment_id: string
  student_id: string
  student_name: string
  student_matricule?: string
  requester?: string
  request_channel: string
  subject: string
  reason: string
  promised_payment_date: string | null
  approved_expiry_date: string | null
  status: DerogationStatus
  reviewer?: string
  reviewed_at: string | null
  decision_comment?: string
  created_at: string
}

const mapDerogation = (item: ApiDerogation): SchoolDerogation => ({
  id: item.id,
  studentEnrollmentId: item.student_enrollment_id,
  studentId: item.student_id,
  studentName: item.student_name,
  studentMatricule: item.student_matricule,
  requester: item.requester,
  requestChannel: item.request_channel,
  subject: item.subject,
  reason: item.reason,
  promisedPaymentDate: item.promised_payment_date ?? undefined,
  approvedExpiryDate: item.approved_expiry_date ?? undefined,
  status: item.status,
  reviewer: item.reviewer,
  reviewedAt: item.reviewed_at ?? undefined,
  decisionComment: item.decision_comment,
  createdAt: item.created_at,
})

export const specialFinanceService = {
  derogations: async (schoolId: string) => {
    const response = await apiClient.get<{ data: ApiDerogation[] }>(`/v1/establishments/${schoolId}/derogations`)
    return response.data.map(mapDerogation)
  },

  createManualDerogation: async (schoolId: string, input: { student_id: string; request_channel: string; subject: string; reason: string; promised_payment_date?: string; approved_expiry_date?: string }) => {
    const response = await apiClient.post<{ data: ApiDerogation }>(`/v1/establishments/${schoolId}/derogations/manual`, input)
    return mapDerogation(response.data)
  },

  approveDerogation: async (schoolId: string, id: string, input: { approved_expiry_date?: string }) => {
    const response = await apiClient.post<{ data: ApiDerogation }>(`/v1/establishments/${schoolId}/derogations/${id}/approve`, input)
    return mapDerogation(response.data)
  },

  rejectDerogation: async (schoolId: string, id: string, decision_comment: string) => {
    const response = await apiClient.post<{ data: ApiDerogation }>(`/v1/establishments/${schoolId}/derogations/${id}/reject`, { decision_comment })
    return mapDerogation(response.data)
  },

  mobileSettings: async (schoolId: string): Promise<SchoolMobileSettings> => {
    const response = await apiClient.get<{ data: { settlement_mode: SchoolMobileSettings['settlementMode']; gateway_driver: string; has_merchant_credentials: boolean } }>(`/v1/establishments/${schoolId}/school-fee-mobile/settings`)
    return { settlementMode: response.data.settlement_mode, gatewayDriver: response.data.gateway_driver, hasMerchantCredentials: response.data.has_merchant_credentials }
  },

  updateMobileSettings: async (schoolId: string, input: { settlement_mode: SchoolMobileSettings['settlementMode']; merchant_credentials?: { merchant_id?: string; api_key?: string; api_secret?: string } }) => {
    const response = await apiClient.put<{ data: { settlement_mode: SchoolMobileSettings['settlementMode']; gateway_driver: string; has_merchant_credentials: boolean } }>(`/v1/establishments/${schoolId}/school-fee-mobile/settings`, input)
    return { settlementMode: response.data.settlement_mode, gatewayDriver: response.data.gateway_driver, hasMerchantCredentials: response.data.has_merchant_credentials }
  },

  mobileTransactions: async (schoolId: string): Promise<{ items: SchoolMobileTransaction[]; remittanceBalance: MobileRemittanceBalance }> => {
    const response = await apiClient.get<{ data: { id: string; reference: string; student_name: string; matricule?: string; operator: string; payer_phone: string; amount: number; currency: 'USD' | 'CDF'; settlement_mode: string; status: string; remittance_status: string; receipt_no?: string; created_at: string; confirmed_at: string | null }[]; remittance_balance: MobileRemittanceBalance }>(`/v1/establishments/${schoolId}/school-fee-mobile/transactions`)
    return { items: response.data.map((item) => ({ id: item.id, reference: item.reference, studentName: item.student_name, matricule: item.matricule, operator: item.operator, payerPhone: item.payer_phone, amount: item.amount, currency: item.currency, settlementMode: item.settlement_mode, status: item.status, remittanceStatus: item.remittance_status, receiptNo: item.receipt_no, createdAt: item.created_at, confirmedAt: item.confirmed_at ?? undefined })), remittanceBalance: response.remittance_balance }
  },
}
