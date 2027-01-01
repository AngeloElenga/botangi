import { apiClient } from '@/lib/api/client'
import { API_URL, IS_DEMO } from '@/lib/config/env'
import { run } from '@/lib/api/run'
import { demoDb, demoId, nowIso } from '@/lib/demo/db'
import { cashboxBalance } from '@/lib/demo/metrics'
import { formatMoney } from '@/lib/utils/format'
import { getClassFullName } from '@/features/students/service'
import type { Cashbox, CashClosure, CashMovement, Currency, EstablishmentExchangeRate, Expense, ExpenseCategory, ExpensePaymentRecord, Fee, FeeCategory, PaymentAllocation, PaymentChannel, StudentFeeDiscount, StudentPayment } from '@/types/domain'

export type FeeFrequency = 'annuel' | 'trimestriel' | 'semestriel' | 'tranche'
export type FeePeriodKey = 'T1' | 'T2' | 'T3' | 'S1' | 'S2'
export type FeeTargetType = 'all' | 'cycle' | 'option' | 'filiere' | 'class'
export interface FeeTargetInput { type: FeeTargetType; id?: string | null }
export interface FeeInstallmentRow { id: string; academicPeriodId: string | null; label: string; position: number; amount: number; dueDate: string | null }
export interface FeeTargetRow extends FeeTargetInput { label: string }
export interface StudentFeeChargeRow {
  id: string
  label: string
  installmentLabel?: string
  dueDate?: string
  due: number
  paid: number
  remaining: number
  discount: number
  currency: Currency
  discounts: StudentFeeDiscount[]
}

export interface FeeRow extends Fee {
  categoryLabel: string
  classLabels: string
  expected: number
  collected: number
  frequency?: FeeFrequency
  periodKey?: FeePeriodKey | null
  installments?: FeeInstallmentRow[]
  targets?: FeeTargetRow[]
}

export interface FeeCategoryOption extends FeeCategory {
  code: string
  referenceCurrency: Currency
  isRequired: boolean
  displayOrder: number
  isActive: boolean
}

export interface BalanceRow {
  rowId: string
  studentId: string
  name: string
  matricule: string
  className: string
  parentIsStaff: boolean
  amounts: Partial<Record<Currency, { due: number; paid: number; balance: number }>>
  state: 'solde' | 'partiel' | 'impaye'
}

export interface PaymentRow extends StudentPayment {
  studentName: string
  feeLabel: string
  cashboxName: string
}

export interface ExpenseRow extends Expense {
  categoryLabel: string
}

export interface CashboxRow extends Cashbox {
  balance: number
  todayOpeningBalance: number
  todayIn: number
  todayOut: number
  todayTheoreticalBalance: number
}

const STANDARD_FEE_CATEGORIES = [
  { code: 'inscription', name: 'Inscription', order: 10 },
  { code: 'minerval', name: 'Minerval', order: 20 },
  { code: 'laboratoire_pratique', name: 'Frais de laboratoire / pratique', order: 30 },
  { code: 'stage', name: 'Frais de stage', order: 40 },
  { code: 'frais_etat', name: 'Frais d’État (EXETAT / TENASOSP / TENAFEP)', order: 50 },
  { code: 'bulletin_fiche', name: 'Bulletin / fiche', order: 60 },
  { code: 'transport', name: 'Transport', order: 70 },
  { code: 'autre', name: 'Autre', order: 80 },
] as const

interface ApiFee {
  id: string
  establishment_id: string
  school_year_id: string
  category_id?: string | null
  category_label: string
  label: string
  amount: string
  currency: Currency
  frequency?: FeeFrequency
  period_key?: FeePeriodKey | null
  installments?: { id: string; academic_period_id: string | null; label: string; position: number; amount: string; due_date: string | null }[]
  targets?: { type: FeeTargetType; id: string | null; label: string }[]
  class_ids: 'all' | string[]
  class_labels: string
  period_label: string
  year_id: string
  expected: string
  collected: string
}

interface ApiFeeCategory {
  id: string
  establishment_id: string
  school_year_id: string
  name: string
  code: string
  reference_currency: Currency
  is_required: boolean
  display_order: number
  is_active: boolean
}

interface ApiFeeCategoryCollection { data: ApiFeeCategory[] }
interface ApiFeeCategoryResponse { data: ApiFeeCategory }

interface ApiBalance {
  student_id: string
  name: string
  matricule: string
  class_name: string
  parent_est_personnel?: boolean
  amounts: Partial<Record<Currency, { due: string; discount: string; paid: string; balance: string }>>
  state: BalanceRow['state']
}

interface ApiStudentCharge {
  id: string
  label: string
  installment_label?: string | null
  due_date?: string | null
  due: string
  paid: string
  remaining: string
  discount?: string
  discount_amount?: string
  currency: Currency
  discounts?: ApiStudentFeeDiscount[]
  adjustments?: ApiStudentFeeDiscount[]
}

interface ApiStudentFeeDiscount {
  id: string
  kind?: 'remise' | 'annulation' | 'exoneration'
  type?: 'reduction' | 'annulation' | 'exoneration'
  amount: string
  reason: string
  recorded_at?: string
  recorded_by?: string
  author_name?: string
  created_at?: string | null
  reversal_of_id?: string | null
  reversal_of_discount_id?: string | null
  is_reversed?: boolean
  reversal_id?: string | null
}

interface ApiSchoolPayment {
  id: string
  school_id: string
  student_id: string
  charge_id: string
  amount: string
  currency: Currency
  amount_applied: string
  currency_applied: Currency
  exchange_rate: string | null
  exchange_rate_date: string | null
  exchange_rate_scope: string | null
  channel: PaymentChannel
  cashbox_id: string | null
  cashbox_name: string
  reference?: string | null
  receipt_no: string
  date: string
  recorded_by: string
  fee_label: string
  student_name: string
  status: 'valide' | 'annule'
  cancel_reason?: string | null
  allocations?: { charge_id: string; fee_label: string; amount_applied: string; currency_applied: Currency }[]
}

interface ApiCashbox {
  id: string
  establishment_id: string
  name: string
  channel: PaymentChannel
  currency: Currency
  status: Cashbox['status']
  opening_balance: string
  balance: string
  today_opening_balance: string
  today_in: string
  today_out: string
  today_theoretical_balance: string
  opened_at: string | null
  closed_at: string | null
  last_counted_balance: string | null
}

interface ApiExpenseCategory {
  id: string
  establishment_id: string
  code: string
  label: string
  monthly_budget_usd: string
  monthly_budget_cdf: string
  is_active: boolean
}

interface ApiExpense {
  id: string
  establishment_id: string
  reference: string
  category_id: string
  category_label: string
  description: string
  beneficiary: string
  amount: string
  currency: Currency
  date: string
  status: Expense['status']
  paid_amount: string
  attachment_name: string | null
  attachment_url: string | null
  history: { at: string | null; actor: string; action: string; note: string | null }[]
  payments?: { id: string; amount_received: string; currency_received: Currency; amount_applied: string; currency_applied: Currency; cashbox_name: string; paid_at: string }[]
}

interface ApiCashMovement {
  id: string
  schoolId: string
  cashboxId: string
  cashboxName: string
  direction: CashMovement['direction']
  amount: string
  currency: Currency
  label: string
  source: CashMovement['source']
  sourceRef: string | null
  date: string
  actor: string
  status: CashMovement['status']
}

interface ApiCashClosure {
  id: string
  establishment_id: string
  cashbox_id: string
  cashbox_name: string
  currency: Currency
  closure_date: string
  opening_balance: string
  total_in: string
  total_out: string
  theoretical_balance: string
  counted_balance: string
  difference: string
  note: string | null
  closed_by: string
  closed_at: string
}

function mapApiCashClosure(closure: ApiCashClosure): CashClosure {
  return {
    id: closure.id,
    schoolId: closure.establishment_id,
    cashboxId: closure.cashbox_id,
    cashboxName: closure.cashbox_name,
    currency: closure.currency,
    closureDate: closure.closure_date,
    openingBalance: Number(closure.opening_balance),
    totalIn: Number(closure.total_in),
    totalOut: Number(closure.total_out),
    theoreticalBalance: Number(closure.theoretical_balance),
    countedBalance: Number(closure.counted_balance),
    difference: Number(closure.difference),
    note: closure.note ?? undefined,
    closedBy: closure.closed_by,
    closedAt: closure.closed_at,
  }
}

function mapApiFee(fee: ApiFee): FeeRow {
  const targets = fee.targets ?? []
  const frequency = fee.frequency ?? 'annuel'
  const frequencyLabels: Record<FeeFrequency, string> = {
    annuel: 'Annuel (paiement unique)',
    trimestriel: 'Trimestriel (3 tranches)',
    semestriel: 'Semestriel (2 tranches)',
    tranche: fee.period_key ? `Tranche spécifique · ${fee.period_key}` : 'Tranche spécifique',
  }
  return {
    id: fee.id,
    schoolId: fee.establishment_id,
    categoryId: fee.category_id ?? undefined,
    categoryLabel: fee.category_label,
    label: fee.label,
    amount: Number(fee.amount),
    currency: fee.currency,
    classIds: targets.some((target) => target.type === 'all') ? 'all' : targets.filter((target) => target.type === 'class').map((target) => target.id!).filter(Boolean),
    classLabels: targets.length ? targets.map((target) => target.label).join(', ') : fee.class_labels,
    periodLabel: frequencyLabels[frequency] ?? fee.period_label,
    yearId: fee.year_id,
    expected: Number(fee.expected),
    collected: Number(fee.collected),
    frequency,
    periodKey: fee.period_key ?? null,
    installments: (fee.installments ?? []).map((installment) => ({
      id: installment.id,
      academicPeriodId: installment.academic_period_id,
      label: installment.label,
      position: installment.position,
      amount: Number(installment.amount),
      dueDate: installment.due_date,
    })),
    targets,
  }
}

function mapApiExpenseCategory(category: ApiExpenseCategory, schoolId: string): ExpenseCategory {
  return {
    id: category.id,
    schoolId,
    label: category.label,
    monthlyBudgetUsd: Number(category.monthly_budget_usd),
    monthlyBudgetCdf: Number(category.monthly_budget_cdf),
    isActive: category.is_active,
  }
}

function mapApiExpense(expense: ApiExpense, schoolId: string): ExpenseRow {
  return {
    id: expense.id,
    schoolId,
    reference: expense.reference,
    categoryId: expense.category_id,
    categoryLabel: expense.category_label,
    description: expense.description,
    beneficiary: expense.beneficiary,
    amount: Number(expense.amount),
    currency: expense.currency,
    date: expense.date,
    status: expense.status,
    paidAmount: Number(expense.paid_amount),
    attachmentName: expense.attachment_name ?? undefined,
    attachmentUrl: expense.attachment_url,
    history: expense.history.map((event) => ({
      at: event.at ?? '',
      actor: event.actor,
      action: event.action,
      note: event.note ?? undefined,
    })),
    payments: (expense.payments ?? []).map((payment): ExpensePaymentRecord => ({
      id: payment.id,
      amountReceived: Number(payment.amount_received),
      currencyReceived: payment.currency_received,
      amountApplied: Number(payment.amount_applied),
      currencyApplied: payment.currency_applied,
      cashboxName: payment.cashbox_name,
      paidAt: payment.paid_at,
    })),
  }
}

function expenseToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Kinshasa' }).format(new Date())
}

function roundCurrency(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100) / 100
}

function mapApiFeeCategory(category: ApiFeeCategory, schoolId: string): FeeCategoryOption {
  return {
    id: category.id,
    schoolId,
    label: category.name,
    code: category.code,
    referenceCurrency: category.reference_currency,
    isRequired: category.is_required,
    displayOrder: category.display_order,
    isActive: category.is_active,
  }
}

function mapApiStudentFeeDiscount(discount: ApiStudentFeeDiscount, chargeId: string): StudentFeeDiscount {
  return {
    id: discount.id,
    chargeId,
    kind: discount.kind ?? (discount.type === 'reduction' ? 'remise' : discount.type === 'exoneration' ? 'exoneration' : 'annulation'),
    amount: Number(discount.amount),
    reason: discount.reason,
    recordedAt: discount.recorded_at ?? discount.created_at ?? '',
    recordedBy: discount.recorded_by ?? discount.author_name ?? '',
    reversalOfId: discount.reversal_of_id ?? discount.reversal_of_discount_id ?? null,
    isReversed: discount.is_reversed ?? false,
    reversalId: discount.reversal_id ?? null,
  }
}

function mapApiPayment(payment: ApiSchoolPayment): PaymentRow {
  return {
    id: payment.id,
    schoolId: payment.school_id,
    studentId: payment.student_id,
    chargeId: payment.charge_id,
    amount: Number(payment.amount),
    currency: payment.currency,
    amountApplied: Number(payment.amount_applied),
    currencyApplied: payment.currency_applied,
    allocations: (payment.allocations ?? [{ charge_id: payment.charge_id, fee_label: payment.fee_label, amount_applied: payment.amount_applied, currency_applied: payment.currency_applied }]).map((allocation) => ({
      chargeId: allocation.charge_id,
      feeLabel: allocation.fee_label,
      amountApplied: Number(allocation.amount_applied),
      currencyApplied: allocation.currency_applied,
    })),
    exchangeRate: payment.exchange_rate === null ? null : Number(payment.exchange_rate),
    exchangeRateDate: payment.exchange_rate_date,
    exchangeRateScope: payment.exchange_rate_scope,
    channel: payment.channel,
    cashboxId: payment.cashbox_id,
    cashboxName: payment.cashbox_name,
    reference: payment.reference ?? undefined,
    receiptNo: payment.receipt_no,
    date: payment.date,
    recordedBy: payment.recorded_by,
    feeLabel: payment.fee_label,
    studentName: payment.student_name,
    status: payment.status,
    cancelReason: payment.cancel_reason ?? undefined,
  }
}

function audit(action: string, target: string, schoolId: string, actor: string) {
  const db = demoDb()
  db.auditLogs.unshift({ id: demoId('audit'), at: nowIso(), actor, action, target, context: db.schools.find((s) => s.id === schoolId)?.shortName ?? '' })
}

function requireOpenBox(schoolId: string, cashboxId: string) {
  const box = demoDb().cashboxes.find((c) => c.id === cashboxId && c.schoolId === schoolId)
  if (!box) throw new Error('Caisse introuvable pour cet établissement.')
  if (box.status !== 'ouverte') throw new Error(`La caisse « ${box.name} » est fermée. Ouvrez-la avant toute opération.`)
  return box
}

/** School fee and payment records use the establishment-scoped Laravel API. */
export const financeService = {
  feeCategories: (schoolId: string) =>
    run(
      async () => {
        const response = await apiClient.get<ApiFeeCategoryCollection>(`/v1/establishments/${schoolId}/fee-categories`)
        return response.data.map((category) => mapApiFeeCategory(category, schoolId))
      },
      (): FeeCategoryOption[] => {
        const db = demoDb()
        for (const definition of STANDARD_FEE_CATEGORIES) {
          if (db.feeCategories.some((category) => category.schoolId === schoolId && category.label.toLocaleLowerCase() === definition.name.toLocaleLowerCase())) continue
          db.feeCategories.push({ id: demoId('fee-category'), schoolId, label: definition.name })
        }
        return db.feeCategories.filter((category) => category.schoolId === schoolId).map((category, index) => {
          const definition = STANDARD_FEE_CATEGORIES.find((item) => item.name.toLocaleLowerCase() === category.label.toLocaleLowerCase())
          return {
            ...category,
            code: definition?.code ?? category.label.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''),
            referenceCurrency: 'USD' as Currency,
            isRequired: false,
            displayOrder: definition?.order ?? 100 + index,
            isActive: true,
          }
        }).sort((left, right) => left.displayOrder - right.displayOrder)
      },
    ),

  createFeeCategory: (schoolId: string, input: { name: string; code?: string; referenceCurrency: Currency; isRequired?: boolean }) =>
    run(
      async () => {
        const response = await apiClient.post<ApiFeeCategoryResponse>(`/v1/establishments/${schoolId}/fee-categories`, {
          name: input.name.trim(),
          code: input.code?.trim() || undefined,
          reference_currency: input.referenceCurrency,
          is_required: input.isRequired ?? false,
        })
        return mapApiFeeCategory(response.data, schoolId)
      },
      (): FeeCategoryOption => {
        const db = demoDb()
        const name = input.name.trim()
        const code = input.code?.trim() || name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
        if (name.length < 2) throw new Error('Saisissez un nom de catégorie de deux caractères au minimum.')
        if (db.feeCategories.some((category) => category.schoolId === schoolId && (category.label.toLocaleLowerCase() === name.toLocaleLowerCase() || category.code === code))) {
          throw new Error('Cette catégorie existe déjà dans cet établissement.')
        }
        const category: FeeCategoryOption = {
          id: demoId('fee-category'), schoolId, label: name, code, referenceCurrency: input.referenceCurrency,
          isRequired: input.isRequired ?? false, displayOrder: 100 + db.feeCategories.filter((item) => item.schoolId === schoolId).length, isActive: true,
        }
        db.feeCategories.push(category)
        return category
      },
    ),

  exchangeRates: (schoolId: string) =>
    run(
      async () => {
        const response = await apiClient.get<{ data: { id: string; establishment_id: string; effective_date: string; cdf_per_usd: string; recorded_by: string }[] }>(`/v1/establishments/${schoolId}/exchange-rates`)
        return response.data.map((rate) => ({ id: rate.id, schoolId: rate.establishment_id, effectiveDate: rate.effective_date, cdfPerUsd: Number(rate.cdf_per_usd), recordedBy: rate.recorded_by }))
      },
      (): EstablishmentExchangeRate[] => demoDb().exchangeRates
        .filter((rate) => rate.schoolId === schoolId)
        .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate)),
    ),

  saveExchangeRate: (schoolId: string, input: { effectiveDate: string; cdfPerUsd: number }, actor: string) =>
    run(
      async () => {
        const response = await apiClient.post<{ data: { id: string; establishment_id: string; effective_date: string; cdf_per_usd: string; recorded_by: string } }>(`/v1/establishments/${schoolId}/exchange-rates`, { effective_date: input.effectiveDate, cdf_per_usd: input.cdfPerUsd })
        const rate = response.data
        return { id: rate.id, schoolId: rate.establishment_id, effectiveDate: rate.effective_date, cdfPerUsd: Number(rate.cdf_per_usd), recordedBy: rate.recorded_by }
      },
      (): EstablishmentExchangeRate => {
        const db = demoDb()
        const existing = db.exchangeRates.find((rate) => rate.schoolId === schoolId && rate.effectiveDate === input.effectiveDate)
        if (existing) {
          existing.cdfPerUsd = input.cdfPerUsd
          existing.recordedBy = actor
          audit('Taux USD/CDF modifié', `${input.cdfPerUsd} CDF pour 1 USD — ${input.effectiveDate}`, schoolId, actor)
          return existing
        }
        const rate: EstablishmentExchangeRate = { id: demoId('rate'), schoolId, effectiveDate: input.effectiveDate, cdfPerUsd: input.cdfPerUsd, recordedBy: actor }
        db.exchangeRates.push(rate)
        audit('Taux USD/CDF enregistré', `${input.cdfPerUsd} CDF pour 1 USD — ${input.effectiveDate}`, schoolId, actor)
        return rate
      },
    ),

  fees: (schoolId: string) =>
    run(
      async () => {
        const response = await apiClient.get<{ data: ApiFee[] }>(`/v1/establishments/${schoolId}/fees`)
        return response.data.map(mapApiFee)
      },
      (): FeeRow[] => {
        const db = demoDb()
        return db.fees
          .filter((f) => f.schoolId === schoolId)
          .map((f) => {
            const charges = db.charges.filter((c) => c.feeId === f.id)
            const chargeIds = new Set(charges.map((c) => c.id))
            return {
              ...f,
              categoryLabel: f.categoryLabel ?? db.feeCategories.find((c) => c.id === f.categoryId)?.label ?? '',
              classLabels: f.classIds === 'all' ? 'Toutes les classes' : f.classIds.map((id) => db.classes.find((c) => c.id === id)?.name).filter(Boolean).join(', '),
              expected: charges.reduce((s, c) => s + c.amount - c.discount, 0),
              collected: db.payments.filter((p) => chargeIds.has(p.chargeId) && p.status === 'valide' && p.currencyApplied === f.currency).reduce((s, p) => s + (p.amountApplied ?? p.amount), 0),
            }
          })
      },
    ),

  createFee: (schoolId: string, input: {
    categoryId: string
    label: string
    amount: number
    currency: Currency
    frequency: FeeFrequency
    periodKey?: FeePeriodKey
    academicPeriodId?: string
    academicPeriodIds?: string[]
    dueDates: string[]
    targets: FeeTargetInput[]
    idempotencyKey: string
  }, actor: string) =>
    run(
      async () => {
        const response = await apiClient.post<{ data: ApiFee }>(`/v1/establishments/${schoolId}/fees`, {
          category_id: input.categoryId,
          label: input.label,
          amount: input.amount,
          currency: input.currency,
          frequency: input.frequency,
          ...(input.periodKey ? { period_key: input.periodKey } : {}),
          ...(input.academicPeriodId ? { academic_period_id: input.academicPeriodId } : {}),
          ...(input.academicPeriodIds?.length ? { academic_period_ids: input.academicPeriodIds } : {}),
          due_dates: input.dueDates,
          targets: input.targets,
          idempotency_key: input.idempotencyKey,
        })
        return mapApiFee(response.data)
      },
      () => {
        const db = demoDb()
        if (!(input.amount > 0)) throw new Error('Le montant doit être supérieur à zéro.')
        const year = db.years.find((y) => y.schoolId === schoolId && y.status === 'en_cours')!
        const category = db.feeCategories.find((item) => item.id === input.categoryId && item.schoolId === schoolId)
        if (!category) throw new Error('Choisissez une catégorie de frais valide.')
        const targetsAll = input.targets.some((target) => target.type === 'all')
        let classIds: Fee['classIds'] = 'all'
        if (!targetsAll) {
          const selectedClassIds = new Set(input.targets.filter((target) => target.type === 'class' && target.id).map((target) => target.id!))
          const selectedStructureIds = new Set(input.targets.filter((target) => target.type !== 'all' && target.type !== 'class' && target.id).map((target) => target.id!))
          const matchesStructure = (nodeId: string | undefined) => {
            let current = nodeId
            const visited = new Set<string>()
            while (current && !visited.has(current)) {
              if (selectedStructureIds.has(current)) return true
              visited.add(current)
              current = db.academicStructureNodes.find((node) => node.id === current)?.parentId ?? undefined
            }
            return false
          }
          classIds = db.classes.filter((classroom) => classroom.schoolId === schoolId && (selectedClassIds.has(classroom.id) || matchesStructure(classroom.academicStructureNodeId))).map((classroom) => classroom.id)
        }
        const frequencyLabel: Record<FeeFrequency, string> = { annuel: 'Annuel (paiement unique)', trimestriel: 'Trimestriel (3 tranches)', semestriel: 'Semestriel (2 tranches)', tranche: `Tranche spécifique · ${input.periodKey ?? ''}` }
        const fee: Fee = { id: demoId('fee'), schoolId, categoryId: category.id, categoryLabel: category.label, label: input.label, amount: input.amount, currency: input.currency, classIds, periodLabel: frequencyLabel[input.frequency], yearId: year.id }
        db.fees.push(fee)
        db.students
          .filter((s) => s.schoolId === schoolId && s.status === 'actif' && (fee.classIds === 'all' || fee.classIds.includes(s.classId)))
          .forEach((s) => db.charges.push({ id: demoId('ch'), schoolId, studentId: s.id, feeId: fee.id, amount: fee.amount, discount: 0, currency: fee.currency }))
        audit('Frais créé', `${fee.label} — ${fee.amount} ${fee.currency}`, schoolId, actor)
        return fee
      },
    ),

  balances: (schoolId: string) =>
    run(
      async () => {
        const response = await apiClient.get<{ data: ApiBalance[] }>(`/v1/establishments/${schoolId}/balances`)
        return response.data.map((row): BalanceRow => ({
          rowId: row.student_id,
          studentId: row.student_id,
          name: row.name,
          matricule: row.matricule,
          className: row.class_name,
          parentIsStaff: row.parent_est_personnel ?? false,
          amounts: Object.fromEntries(Object.entries(row.amounts ?? {}).map(([currency, amount]) => [currency, {
            due: Number(amount.due),
            paid: Number(amount.paid),
            balance: Number(amount.balance),
          }])) as BalanceRow['amounts'],
          state: row.state,
        }))
      },
      (): BalanceRow[] => {
        const db = demoDb()
        return db.students
          .filter((s) => s.schoolId === schoolId && s.status === 'actif')
          .map((s) => {
            const charges = db.charges.filter((charge) => charge.studentId === s.id && charge.schoolId === schoolId)
            const currencies = [...new Set(charges.map((charge) => charge.currency))]
            const amounts: BalanceRow['amounts'] = {}
            for (const currency of currencies) {
              const due = charges.filter((charge) => charge.currency === currency).reduce((sum, charge) => sum + charge.amount - charge.discount, 0)
              const paid = db.payments.filter((payment) => payment.studentId === s.id && payment.status === 'valide' && payment.currencyApplied === currency).reduce((sum, payment) => sum + (payment.amountApplied ?? payment.amount), 0)
              amounts[currency] = { due, paid, balance: Math.max(0, due - paid) }
            }
            const hasBalance = Object.values(amounts).some((amount) => (amount?.balance ?? 0) > 0)
            const hasPaid = Object.values(amounts).some((amount) => (amount?.paid ?? 0) > 0)
            return {
              rowId: s.id,
              studentId: s.id,
              name: `${s.lastName} ${s.postName} ${s.firstName}`,
              matricule: s.matricule,
              className: (() => { const classroom = db.classes.find((c) => c.id === s.classId); return classroom ? getClassFullName(classroom) : '' })(),
              parentIsStaff: false,
              amounts,
              state: hasBalance ? (hasPaid ? 'partiel' : 'impaye') : 'solde',
            }
          })
      },
    ),

  studentCharges: (schoolId: string, studentId: string) =>
    run(
      async () => {
        const response = await apiClient.get<{ data: ApiStudentCharge[] }>(`/v1/establishments/${schoolId}/students/${studentId}/charges`)
        return response.data.map((charge) => {
          const discount = Number(charge.discount_amount ?? charge.discount ?? 0)
          const discounts = (charge.adjustments ?? charge.discounts ?? []).map((item) => mapApiStudentFeeDiscount(item, charge.id))
          return {
            id: charge.id,
            label: charge.label,
            due: Number(charge.due) + discount,
            paid: Number(charge.paid),
            remaining: Number(charge.remaining),
            discount,
            currency: charge.currency,
            installmentLabel: charge.installment_label ?? undefined,
            dueDate: charge.due_date ?? undefined,
            discounts,
          }
        })
      },
      () => {
        const db = demoDb()
        return db.charges
          .filter((c) => c.studentId === studentId && c.schoolId === schoolId)
          .map((c) => {
            const due = c.amount
            const paid = db.payments.filter((p) => p.chargeId === c.id && p.status === 'valide' && p.currencyApplied === c.currency).reduce((s, p) => s + (p.amountApplied ?? p.amount), 0)
            return { id: c.id, label: db.fees.find((f) => f.id === c.feeId)?.label ?? '', due, paid, remaining: due - c.discount - paid, discount: c.discount, currency: c.currency, installmentLabel: undefined, dueDate: undefined, discounts: c.discounts ?? [] }
          })
      },
      120,
    ),

  addStudentFeeDiscount: (schoolId: string, chargeId: string, amount: number, reason: string, actor: string) =>
    run(
      async () => {
        const response = await apiClient.post<{ data: ApiStudentFeeDiscount }>(`/v1/establishments/${schoolId}/charges/${chargeId}/discounts`, { amount, reason: reason.trim() })
        return mapApiStudentFeeDiscount(response.data, chargeId)
      },
      () => {
        const db = demoDb()
        const charge = db.charges.find((item) => item.id === chargeId && item.schoolId === schoolId)
        if (!charge) throw new Error('Frais élève introuvable dans cet établissement.')
        if (!Number.isFinite(amount) || amount <= 0) throw new Error('Le montant de la remise doit être supérieur à zéro.')
        const paid = db.payments.filter((payment) => payment.chargeId === charge.id && payment.status === 'valide' && payment.currencyApplied === charge.currency).reduce((sum, payment) => sum + (payment.amountApplied ?? payment.amount), 0)
        if (amount > charge.amount - charge.discount - paid) throw new Error('La remise dépasse le solde restant du frais.')
        const operation: StudentFeeDiscount = { id: demoId('discount'), chargeId, kind: 'remise', amount, reason: reason.trim(), recordedAt: nowIso(), recordedBy: actor, reversalOfId: null }
        charge.discount += amount
        charge.discounts = [...(charge.discounts ?? []), operation]
        audit('Remise de frais accordée', `${db.fees.find((fee) => fee.id === charge.feeId)?.label ?? 'Frais'} — ${amount} ${charge.currency} — ${reason.trim()}`, schoolId, actor)
        return operation
      },
      0,
    ),

  reverseStudentFeeDiscount: (schoolId: string, chargeId: string, discountId: string, reason: string, actor: string) =>
    run(
      async () => {
        const response = await apiClient.post<{ data: ApiStudentFeeDiscount }>(`/v1/establishments/${schoolId}/charges/${chargeId}/discounts/${discountId}/reverse`, { reason: reason.trim() })
        return mapApiStudentFeeDiscount(response.data, chargeId)
      },
      () => {
        const db = demoDb()
        const charge = db.charges.find((item) => item.id === chargeId && item.schoolId === schoolId)
        if (!charge) throw new Error('Frais élève introuvable dans cet établissement.')
        const operations = charge.discounts ?? []
        const original = operations.find((operation) => operation.id === discountId && operation.kind === 'remise')
        if (!original || operations.some((operation) => operation.kind === 'annulation' && operation.reversalOfId === discountId)) throw new Error('Cette remise a déjà été annulée ou est introuvable.')
        const reversal: StudentFeeDiscount = { id: demoId('discount-reversal'), chargeId, kind: 'annulation', amount: -original.amount, reason: reason.trim(), recordedAt: nowIso(), recordedBy: actor, reversalOfId: original.id }
        charge.discount = Math.max(0, charge.discount - original.amount)
        charge.discounts = [...operations, reversal]
        audit('Remise de frais annulée', `${db.fees.find((fee) => fee.id === charge.feeId)?.label ?? 'Frais'} — ${original.amount} ${charge.currency} — ${reason.trim()}`, schoolId, actor)
        return reversal
      },
      0,
    ),

  removeStudentCharge: (schoolId: string, chargeId: string, reason: string, actor: string) =>
    run(
      async () => {
        const response = await apiClient.post<{ data: ApiStudentFeeDiscount }>(`/v1/establishments/${schoolId}/charges/${chargeId}/remove`, { reason: reason.trim() })
        return mapApiStudentFeeDiscount(response.data, chargeId)
      },
      () => {
        const db = demoDb()
        const charge = db.charges.find((item) => item.id === chargeId && item.schoolId === schoolId)
        if (!charge) throw new Error('Frais élève introuvable dans cet établissement.')
        const paid = db.payments.filter((payment) => payment.chargeId === charge.id && payment.status === 'valide' && payment.currencyApplied === charge.currency).reduce((sum, payment) => sum + (payment.amountApplied ?? payment.amount), 0)
        const remaining = Math.max(0, charge.amount - charge.discount - paid)
        if (paid > 0 || remaining <= 0) throw new Error('Seul un frais sans paiement peut être retiré.')
        charge.discount += remaining
        const removal: StudentFeeDiscount = { id: demoId('fee-removal'), chargeId, kind: 'exoneration', amount: remaining, reason: reason.trim(), recordedAt: nowIso(), recordedBy: actor, reversalOfId: null }
        charge.discounts = [...(charge.discounts ?? []), removal]
        audit('Frais élève retiré', `${db.fees.find((fee) => fee.id === charge.feeId)?.label ?? 'Frais'} — ${remaining} ${charge.currency} — ${reason.trim()}`, schoolId, actor)
        return removal
      },
      0,
    ),

  payments: (schoolId: string, studentId?: string) =>
    run(
      async () => {
        const query = studentId ? `?student_id=${encodeURIComponent(studentId)}` : ''
        const response = await apiClient.get<{ data: ApiSchoolPayment[] }>(`/v1/establishments/${schoolId}/payments${query}`)
        return response.data.map(mapApiPayment)
      },
      (): PaymentRow[] => {
        const db = demoDb()
        return db.payments
          .filter((p) => p.schoolId === schoolId && (!studentId || p.studentId === studentId))
          .map((p) => {
            const st = db.students.find((s) => s.id === p.studentId)
            const charge = db.charges.find((c) => c.id === p.chargeId)
            return {
              ...p,
              studentName: st ? `${st.lastName} ${st.firstName}` : '',
              feeLabel: db.fees.find((f) => f.id === charge?.feeId)?.label ?? '',
              cashboxName: db.cashboxes.find((c) => c.id === p.cashboxId)?.name ?? '',
            }
          })
          .sort((a, b) => b.date.localeCompare(a.date))
      },
    ),

  collect: (schoolId: string, input: { studentId: string; allocations: { chargeId: string; amountApplied: number }[]; amount: number; currency: Currency; channel: PaymentChannel; idempotencyKey: string; cashboxId?: string; reference?: string }, actor: string) =>
    run(
      async () => {
        const response = await apiClient.post<{ data: ApiSchoolPayment }>(`/v1/establishments/${schoolId}/payments`, {
          student_id: input.studentId,
          allocations: input.allocations.map((allocation) => ({ charge_id: allocation.chargeId, amount_applied: allocation.amountApplied })),
          amount: input.amount,
          currency: input.currency,
          channel: input.channel,
          cashbox_id: input.cashboxId,
          reference: input.reference,
          idempotency_key: input.idempotencyKey,
        })
        return mapApiPayment(response.data)
      },
      () => {
        const db = demoDb()
        const box = db.cashboxes.find((item) => item.schoolId === schoolId && item.id === input.cashboxId && item.channel === input.channel && item.currency === input.currency && item.status === 'ouverte')
        if (!box) throw new Error(`Aucune caisse ouverte en ${input.currency} pour ce canal.`)
        if (!(input.amount > 0)) throw new Error('Le montant doit être supérieur à zéro.')
        const applied = input.allocations.map((allocation) => {
          const charge = db.charges.find((item) => item.id === allocation.chargeId && item.studentId === input.studentId && item.schoolId === schoolId)
          if (!charge) throw new Error('Frais introuvable pour cet élève.')
          const paid = db.payments.filter((payment) => payment.chargeId === charge.id && payment.status === 'valide').reduce((sum, payment) => sum + (payment.currencyApplied === charge.currency ? payment.amountApplied ?? payment.amount : 0), 0)
          const remaining = charge.amount - charge.discount - paid
          if (!(allocation.amountApplied > 0) || allocation.amountApplied > remaining + 0.001) throw new Error(`Le montant appliqué au frais « ${db.fees.find((fee) => fee.id === charge.feeId)?.label ?? ''} » dépasse le reste dû.`)
          return { charge, amountApplied: allocation.amountApplied }
        })
        if (applied.length === 0) throw new Error('Sélectionnez au moins un frais à régler.')
        let exchangeRate: number | null = null
        let exchangeRateDate: string | null = null
        let exchangeRateScope: string | null = null
        if (applied.some(({ charge }) => input.currency !== charge.currency)) {
          exchangeRateDate = db.today
          exchangeRate = db.exchangeRates.find((rate) => rate.schoolId === schoolId && rate.effectiveDate === exchangeRateDate)?.cdfPerUsd ?? null
          if (!exchangeRate) throw new Error('Aucun taux USD/CDF de cet établissement n’est enregistré pour aujourd’hui. Saisissez le taux du jour avant de convertir ce paiement.')
        }
        const expectedReceived = Math.round(applied.reduce((sum, item) => {
          if (item.charge.currency === input.currency) return sum + item.amountApplied
          const converted = item.charge.currency === 'USD' ? item.amountApplied * (exchangeRate ?? 0) : item.amountApplied / (exchangeRate ?? 1)
          return sum + Math.round((converted + Number.EPSILON) * 100) / 100
        }, 0) * 100) / 100
        if (Math.abs(expectedReceived - input.amount) > 0.009) throw new Error(`Le total reçu calculé (${formatMoney(expectedReceived, input.currency)}) ne correspond pas au montant indiqué.`)
        if (input.channel !== 'especes' && !input.reference?.trim()) throw new Error('Une référence de transaction est requise pour ce canal.')
        const school = db.schools.find((s) => s.id === schoolId)!
        const receiptNo = `${school.code}-R${String(db.payments.filter((p) => p.schoolId === schoolId).length + 1).padStart(5, '0')}`
        const first = applied[0]
        const allocations: PaymentAllocation[] = applied.map(({ charge, amountApplied }) => ({ chargeId: charge.id, feeLabel: db.fees.find((fee) => fee.id === charge.feeId)?.label ?? '', amountApplied, currencyApplied: charge.currency }))
        const payment: StudentPayment = { id: demoId('pay'), schoolId, studentId: input.studentId, chargeId: first.charge.id, amount: input.amount, currency: input.currency, amountApplied: first.amountApplied, currencyApplied: first.charge.currency, allocations, exchangeRate, exchangeRateDate, exchangeRateScope, channel: input.channel, cashboxId: box.id, reference: input.reference, receiptNo, date: nowIso(), recordedBy: actor, status: 'valide' }
        db.payments.push(payment)
        db.cashMovements.push({ id: demoId('mv'), schoolId, cashboxId: box.id, direction: 'entree', amount: input.amount, label: `Paiement de ${allocations.length} frais`, source: 'paiement_eleve', sourceRef: payment.id, date: payment.date, actor, status: 'valide' })
        audit('Paiement encaissé', `${receiptNo} — ${input.amount} ${input.currency}`, schoolId, actor)
        return payment
      },
    ),

  receiptUrl: (schoolId: string, paymentId: string): string | null => IS_DEMO
    ? null
    : `${API_URL}/api/v1/establishments/${encodeURIComponent(schoolId)}/payments/${encodeURIComponent(paymentId)}/receipt`,

  downloadReceipt: (schoolId: string, paymentId: string, format: 'thermal' | 'a4' | 'a5' = 'thermal'): Promise<Blob> =>
    apiClient.download(`/v1/establishments/${encodeURIComponent(schoolId)}/payments/${encodeURIComponent(paymentId)}/receipt?format=${format}`),

  cancelPayment: (schoolId: string, paymentId: string, reason: string, actor: string) =>
    run(
      () => apiClient.post<void>(`/v1/establishments/${schoolId}/payments/${paymentId}/cancel`, { reason }),
      () => {
        const db = demoDb()
        const p = db.payments.find((x) => x.id === paymentId && x.schoolId === schoolId)
        if (!p) throw new Error('Paiement introuvable.')
        if (p.status === 'annule') throw new Error('Ce paiement est déjà annulé.')
        if (!reason.trim()) throw new Error("Le motif d'annulation est obligatoire.")
        p.status = 'annule'
        p.cancelReason = reason
        const mv = db.cashMovements.find((m) => m.sourceRef === p.id)
        if (mv) mv.status = 'annule'
        audit('Paiement annulé', `${p.receiptNo} — ${reason}`, schoolId, actor)
      },
    ),

  /* ---------- Expenses ---------- */
  expenseCategories: (schoolId: string) =>
    run(
      async () => {
        const response = await apiClient.get<{ data: ApiExpenseCategory[] }>(`/v1/establishments/${schoolId}/expense-categories`)
        return response.data.map((category) => mapApiExpenseCategory(category, schoolId))
      },
      () => {
        return demoDb().expenseCategories.filter((category) => category.schoolId === schoolId && category.isActive !== false)
      },
    ),

  createExpenseCategory: (schoolId: string, input: { name: string; monthlyBudgetUsd: number; monthlyBudgetCdf: number }, actor: string) =>
    run(
      async () => {
        const response = await apiClient.post<{ data: ApiExpenseCategory }>(`/v1/establishments/${schoolId}/expense-categories`, {
          name: input.name.trim(),
          monthly_budget_usd: input.monthlyBudgetUsd,
          monthly_budget_cdf: input.monthlyBudgetCdf,
        })
        return mapApiExpenseCategory(response.data, schoolId)
      },
      () => {
        const db = demoDb()
        const name = input.name.trim()
        if (name.length < 2) throw new Error('Saisissez un nom de rubrique de deux caractères au minimum.')
        if (db.expenseCategories.some((category) => category.schoolId === schoolId && category.isActive !== false && category.label.toLocaleLowerCase() === name.toLocaleLowerCase())) {
          throw new Error('Cette rubrique existe déjà dans cet établissement.')
        }
        const category: ExpenseCategory = {
          id: demoId('expense-category'),
          schoolId,
          label: name,
          monthlyBudgetUsd: input.monthlyBudgetUsd,
          monthlyBudgetCdf: input.monthlyBudgetCdf,
          isActive: true,
        }
        db.expenseCategories.push(category)
        audit('Rubrique créée', name, schoolId, actor)
        return category
      },
    ),

  updateExpenseCategory: (schoolId: string, categoryId: string, input: { name: string; monthlyBudgetUsd: number; monthlyBudgetCdf: number }) =>
    run(
      async () => {
        const response = await apiClient.patch<{ data: ApiExpenseCategory }>(`/v1/establishments/${schoolId}/expense-categories/${categoryId}`, {
          name: input.name.trim(),
          monthly_budget_usd: input.monthlyBudgetUsd,
          monthly_budget_cdf: input.monthlyBudgetCdf,
        })
        return mapApiExpenseCategory(response.data, schoolId)
      },
      () => {
        const category = demoDb().expenseCategories.find((item) => item.id === categoryId && item.schoolId === schoolId)
        if (!category) throw new Error('Rubrique introuvable.')
        const name = input.name.trim()
        if (name.length < 2) throw new Error('Le nom de la rubrique doit contenir au moins deux caractères.')
        if (demoDb().expenseCategories.some((item) => item.schoolId === schoolId && item.id !== categoryId && item.label.toLocaleLowerCase() === name.toLocaleLowerCase())) {
          throw new Error('Une rubrique porte déjà ce nom dans cet établissement.')
        }
        category.label = name
        category.monthlyBudgetUsd = input.monthlyBudgetUsd
        category.monthlyBudgetCdf = input.monthlyBudgetCdf
        return category
      },
    ),

  deleteExpenseCategory: (schoolId: string, categoryId: string, actor: string) =>
    run(
      async () => {
        await apiClient.delete<void>(`/v1/establishments/${schoolId}/expense-categories/${categoryId}`)
      },
      () => {
        const category = demoDb().expenseCategories.find((item) => item.id === categoryId && item.schoolId === schoolId)
        if (!category) throw new Error('Rubrique introuvable.')
        category.isActive = false
        audit('Rubrique archivée', category.label, schoolId, actor)
      },
    ),

  updateExpense: (schoolId: string, expenseId: string, input: Pick<Expense, 'categoryId' | 'description' | 'beneficiary' | 'amount' | 'currency' | 'date'>, actor: string) =>
    run(
      async () => {
        const response = await apiClient.patch<{ data: ApiExpense }>(`/v1/establishments/${schoolId}/expenses/${expenseId}`, {
          category_id: input.categoryId,
          description: input.description.trim(),
          beneficiary: input.beneficiary.trim(),
          amount: input.amount.toFixed(2),
          currency: input.currency,
          date: input.date,
        })
        return mapApiExpense(response.data, schoolId)
      },
      () => {
        const expense = demoDb().expenses.find((item) => item.id === expenseId && item.schoolId === schoolId)
        if (!expense) throw new Error('Dépense introuvable.')
        if (expense.paidAmount > 0) throw new Error('Une dépense déjà payée ne peut plus être modifiée.')
        if (!['brouillon', 'en_attente', 'approuvee', 'rejetee'].includes(expense.status)) throw new Error('Cette dépense ne peut plus être modifiée.')
        const requiredApproval = expense.status === 'en_attente' || expense.status === 'approuvee'
        const previous = `${expense.description} · ${expense.beneficiary} · ${expense.amount.toFixed(2)} ${expense.currency}`
        expense.categoryId = input.categoryId
        expense.description = input.description.trim()
        expense.beneficiary = input.beneficiary.trim()
        expense.amount = input.amount
        expense.currency = input.currency
        expense.date = input.date
        if (expense.status === 'approuvee') expense.status = 'en_attente'
        expense.history.push({ at: nowIso(), actor, action: requiredApproval ? 'Modification soumise pour approbation' : 'Dépense modifiée', note: `Avant : ${previous}` })
        audit('Dépense modifiée', expense.reference, schoolId, actor)
        return { ...expense, categoryLabel: demoDb().expenseCategories.find((category) => category.id === expense.categoryId)?.label ?? '' }
      },
    ),

  expenses: (schoolId: string) =>
    run(
      async () => {
        const response = await apiClient.get<{ data: ApiExpense[] }>(`/v1/establishments/${schoolId}/expenses`)
        return response.data.map((expense) => mapApiExpense(expense, schoolId))
      },
      (): ExpenseRow[] => {
        const db = demoDb()
        return db.expenses
          .filter((e) => e.schoolId === schoolId)
          .map((e) => ({ ...e, categoryLabel: db.expenseCategories.find((c) => c.id === e.categoryId)?.label ?? '' }))
          .sort((a, b) => b.date.localeCompare(a.date))
      },
    ),

  createExpense: (schoolId: string, input: Pick<Expense, 'categoryId' | 'description' | 'beneficiary' | 'amount' | 'currency' | 'date'> & { attachment?: File | null }, submit: boolean, actor: string) =>
    run(
      async () => {
        const body = new FormData()
        body.set('category_id', input.categoryId)
        body.set('description', input.description.trim())
        body.set('beneficiary', input.beneficiary.trim())
        body.set('amount', input.amount.toFixed(2))
        body.set('currency', input.currency)
        body.set('date', input.date)
        // Laravel's boolean validator accepts 1/0 in multipart form data,
        // while the strings "true" and "false" are rejected.
        body.set('submit', submit ? '1' : '0')
        if (input.attachment) body.set('attachment', input.attachment)
        const response = await apiClient.post<{ data: ApiExpense }>(`/v1/establishments/${schoolId}/expenses`, body)
        return mapApiExpense(response.data, schoolId)
      },
      () => {
        const db = demoDb()
        if (!(input.amount > 0)) throw new Error('Le montant doit être supérieur à zéro.')
        const school = db.schools.find((s) => s.id === schoolId)!
        const e: Expense = {
          id: demoId('dep'),
          schoolId,
          reference: `DEP-${school.code}-${String(db.expenses.filter((x) => x.schoolId === schoolId).length + 1).padStart(4, '0')}`,
          categoryId: input.categoryId,
          description: input.description.trim(),
          beneficiary: input.beneficiary.trim(),
          amount: input.amount,
          currency: input.currency,
          date: input.date,
          status: submit ? 'en_attente' : 'brouillon',
          paidAmount: 0,
          attachmentName: input.attachment?.name,
          history: [{ at: nowIso(), actor, action: submit ? 'Créée et soumise' : 'Créée (brouillon)' }],
        }
        db.expenses.push(e)
        audit('Dépense créée', e.reference, schoolId, actor)
        return e
      },
    ),

  transitionExpense: (schoolId: string, expenseId: string, action: 'submit' | 'approve' | 'reject' | 'cancel', note: string, actor: string) =>
    run(
      async () => {
        const response = await apiClient.post<{ data: ApiExpense }>(`/v1/establishments/${schoolId}/expenses/${expenseId}/${action}`, { note })
        return mapApiExpense(response.data, schoolId)
      },
      () => {
        const db = demoDb()
        const e = db.expenses.find((x) => x.id === expenseId && x.schoolId === schoolId)
        if (!e) throw new Error('Dépense introuvable.')
        const allowed: Record<typeof action, Expense['status'][]> = {
          submit: ['brouillon', 'rejetee'],
          approve: ['en_attente'],
          reject: ['en_attente'],
          cancel: ['brouillon', 'en_attente', 'approuvee', 'rejetee'],
        }
        if (!allowed[action].includes(e.status)) throw new Error('Cette action n’est pas possible dans l’état actuel de la dépense.')
        if ((action === 'reject' || action === 'cancel') && !note.trim()) throw new Error('Un motif est obligatoire.')
        const next = { submit: 'en_attente', approve: 'approuvee', reject: 'rejetee', cancel: 'annulee' } as const
        const labels = { submit: 'Soumise pour approbation', approve: 'Approuvée', reject: 'Rejetée', cancel: 'Annulée' }
        e.status = next[action]
        e.history.push({ at: nowIso(), actor, action: labels[action], note: note || undefined })
        audit(`Dépense ${labels[action].toLowerCase()}`, e.reference, schoolId, actor)
        return e
      },
    ),

  payExpense: (schoolId: string, expenseId: string, amount: number, cashboxId: string, idempotencyKey: string, actor: string) =>
    run(
      async () => {
        const response = await apiClient.post<{ data: ApiExpense }>(`/v1/establishments/${schoolId}/expenses/${expenseId}/pay`, {
          amount,
          cashbox_id: cashboxId,
          idempotency_key: idempotencyKey,
        })
        return mapApiExpense(response.data, schoolId)
      },
      () => {
        const db = demoDb()
        const e = db.expenses.find((x) => x.id === expenseId && x.schoolId === schoolId)
        if (!e) throw new Error('Dépense introuvable.')
        if (e.status !== 'approuvee' && e.status !== 'partiellement_payee') throw new Error('Seule une dépense approuvée peut être payée.')
        const box = requireOpenBox(schoolId, cashboxId)
        let amountApplied = amount
        if (box.currency !== e.currency) {
          const rate = db.exchangeRates.find((item) => item.schoolId === schoolId && item.effectiveDate === expenseToday())?.cdfPerUsd
          if (!rate) throw new Error(`Aucun taux USD/CDF de cet établissement n’est enregistré pour aujourd’hui (${expenseToday()}).`)
          amountApplied = box.currency === 'USD' ? roundCurrency(amount * rate) : roundCurrency(amount / rate)
        }
        const remaining = e.amount - e.paidAmount
        if (!(amount > 0) || amountApplied > remaining + 0.001) throw new Error(`Le montant imputé dépasse le reste de ${formatMoney(remaining, e.currency)}.`)
        if (cashboxBalance(box.id) < amount) throw new Error(`Solde insuffisant dans « ${box.name} ».`)
        e.paidAmount += amountApplied
        e.status = e.paidAmount >= e.amount ? 'payee' : 'partiellement_payee'
        e.history.push({ at: nowIso(), actor, action: `Décaissement de ${formatMoney(amount, box.currency)} imputé à ${formatMoney(amountApplied, e.currency)} (${box.name})` })
        db.cashMovements.push({ id: demoId('mv'), schoolId, cashboxId: box.id, direction: 'sortie', amount, label: e.description, source: 'depense', sourceRef: e.id, date: nowIso(), actor, status: 'valide' })
        audit('Dépense payée', `${e.reference} — ${formatMoney(amount, box.currency)}`, schoolId, actor)
        return e
      },
    ),

  downloadExpenseAttachment: (schoolId: string, expenseId: string) =>
    apiClient.download(`/v1/establishments/${schoolId}/expenses/${expenseId}/attachment`),

  downloadExpenseVoucher: (schoolId: string, expenseId: string, paymentId: string) =>
    apiClient.download(`/v1/establishments/${schoolId}/expenses/${expenseId}/payments/${paymentId}/voucher`),

  /* ---------- Cash ---------- */
  cashboxes: (schoolId: string) =>
    run(
      async () => {
        const response = await apiClient.get<{ data: ApiCashbox[] }>(`/v1/establishments/${schoolId}/cashboxes`)
        return response.data.map((box) => ({
          id: box.id,
          schoolId: box.establishment_id,
          name: box.name,
          channel: box.channel,
          currency: box.currency,
          status: box.status,
          openingBalance: Number(box.opening_balance),
          todayOpeningBalance: Number(box.today_opening_balance),
          openedAt: box.opened_at ?? undefined,
          closedAt: box.closed_at ?? undefined,
          lastCountedBalance: box.last_counted_balance === null ? undefined : Number(box.last_counted_balance),
          balance: Number(box.balance),
          todayIn: Number(box.today_in),
          todayOut: Number(box.today_out),
          todayTheoreticalBalance: Number(box.today_theoretical_balance),
        }))
      },
      (): CashboxRow[] => {
        const db = demoDb()
        return db.cashboxes
          .filter((c) => c.schoolId === schoolId)
          .map((c) => {
            const today = db.cashMovements.filter((m) => m.cashboxId === c.id && m.status === 'valide' && m.date.startsWith(db.today) && m.source !== 'ouverture')
            const beforeToday = db.cashMovements.filter((m) => m.cashboxId === c.id && m.status === 'valide' && m.date.slice(0, 10) < db.today && m.source !== 'ouverture')
            const todayOpeningBalance = c.openingBalance + beforeToday.filter((m) => m.direction === 'entree').reduce((sum, m) => sum + m.amount, 0) - beforeToday.filter((m) => m.direction === 'sortie').reduce((sum, m) => sum + m.amount, 0)
            const todayIn = today.filter((m) => m.direction === 'entree').reduce((s, m) => s + m.amount, 0)
            const todayOut = today.filter((m) => m.direction === 'sortie').reduce((s, m) => s + m.amount, 0)

            return {
              ...c,
              balance: cashboxBalance(c.id),
              todayOpeningBalance,
              todayIn,
              todayOut,
              todayTheoreticalBalance: todayOpeningBalance + todayIn - todayOut,
            }
          })
      },
    ),

  movements: (schoolId: string, cashboxId?: string) =>
    run(
      async () => {
        const response = await apiClient.get<{ data: ApiCashMovement[] }>(`/v1/establishments/${schoolId}/cash-movements`, { query: { cashbox_id: cashboxId } })
        return response.data.map((movement) => ({
          id: movement.id,
          schoolId: movement.schoolId,
          cashboxId: movement.cashboxId,
          direction: movement.direction,
          amount: Number(movement.amount),
          currency: movement.currency,
          label: movement.label,
          source: movement.source,
          sourceRef: movement.sourceRef ?? undefined,
          date: movement.date,
          actor: movement.actor,
          status: movement.status,
        }))
      },
      () => {
        const db = demoDb()
        return db.cashMovements
          .filter((m) => m.schoolId === schoolId && (!cashboxId || m.cashboxId === cashboxId))
          .map((m) => ({
            ...m,
            sourceRef: m.sourceRef,
            currency: db.cashboxes.find((c) => c.id === m.cashboxId)?.currency ?? 'USD',
            cashboxName: db.cashboxes.find((c) => c.id === m.cashboxId)?.name ?? '',
          }))
          .sort((a, b) => b.date.localeCompare(a.date))
      },
    ),

  cashClosures: (schoolId: string, cashboxId?: string) =>
    run(
      async () => {
        const response = await apiClient.get<{ data: ApiCashClosure[] }>(`/v1/establishments/${schoolId}/cash-closures`, { query: { cashbox_id: cashboxId } })
        return response.data.map(mapApiCashClosure)
      },
      () => demoDb().cashClosures
        .filter((closure) => closure.schoolId === schoolId && (!cashboxId || closure.cashboxId === cashboxId))
        .sort((left, right) => right.closedAt.localeCompare(left.closedAt)),
    ),

  openCashbox: (schoolId: string, cashboxId: string, actor: string) =>
    run(
      () => apiClient.post<void>(`/v1/establishments/${schoolId}/cashboxes/${cashboxId}/open`),
      () => {
        const box = demoDb().cashboxes.find((c) => c.id === cashboxId && c.schoolId === schoolId)!
        if (box.status === 'ouverte') throw new Error('Cette caisse est déjà ouverte.')
        box.status = 'ouverte'
        box.openedAt = nowIso()
        audit('Caisse ouverte', box.name, schoolId, actor)
      },
    ),

  closeCashbox: (schoolId: string, cashboxId: string, counted: number, note: string, actor: string) =>
    run(
      async () => {
        const response = await apiClient.post<{ data: { difference: string } }>(`/v1/establishments/${schoolId}/cashboxes/${cashboxId}/close`, { counted, note })
        return { difference: Number(response.data.difference) }
      },
      () => {
        const db = demoDb()
        const box = db.cashboxes.find((c) => c.id === cashboxId && c.schoolId === schoolId)!
        if (box.status !== 'ouverte') throw new Error('Cette caisse est déjà fermée.')
        if (!(counted >= 0)) throw new Error('Le montant compté est invalide.')
        const dayMovements = db.cashMovements.filter((movement) => movement.cashboxId === box.id && movement.status === 'valide' && movement.date.startsWith(db.today) && movement.source !== 'ouverture')
        const priorMovements = db.cashMovements.filter((movement) => movement.cashboxId === box.id && movement.status === 'valide' && movement.date.slice(0, 10) < db.today && movement.source !== 'ouverture')
        const openingBalance = box.openingBalance + priorMovements.filter((movement) => movement.direction === 'entree').reduce((sum, movement) => sum + movement.amount, 0) - priorMovements.filter((movement) => movement.direction === 'sortie').reduce((sum, movement) => sum + movement.amount, 0)
        const totalIn = dayMovements.filter((movement) => movement.direction === 'entree').reduce((sum, movement) => sum + movement.amount, 0)
        const totalOut = dayMovements.filter((movement) => movement.direction === 'sortie').reduce((sum, movement) => sum + movement.amount, 0)
        const theoretical = openingBalance + totalIn - totalOut
        const difference = Math.round((counted - theoretical) * 100) / 100
        if (difference !== 0 && !note.trim()) throw new Error('Un écart a été constaté : un commentaire est obligatoire.')
        db.cashClosures.push({
          id: demoId('cash-closure'),
          schoolId,
          cashboxId,
          cashboxName: box.name,
          currency: box.currency,
          closureDate: db.today,
          openingBalance,
          totalIn,
          totalOut,
          theoreticalBalance: theoretical,
          countedBalance: counted,
          difference,
          note: note.trim() || undefined,
          closedBy: actor,
          closedAt: nowIso(),
        })
        if (difference !== 0) {
          db.cashMovements.push({ id: demoId('mv'), schoolId, cashboxId, direction: difference > 0 ? 'entree' : 'sortie', amount: Math.abs(difference), label: `Écart de clôture — ${note}`, source: 'ajustement', date: nowIso(), actor, status: 'valide' })
        }
        box.status = 'fermee'
        box.closedAt = nowIso()
        box.lastCountedBalance = counted
        audit('Caisse clôturée', `${box.name} — compté ${counted} USD, écart ${difference} USD`, schoolId, actor)
        return { difference }
      },
    ),

  createCashbox: (schoolId: string, input: Pick<Cashbox, 'name' | 'channel' | 'currency' | 'openingBalance'>, actor: string) =>
    run(
      async () => {
        const response = await apiClient.post<{ data: ApiCashbox }>(`/v1/establishments/${schoolId}/cashboxes`, {
          name: input.name.trim(),
          channel: input.channel,
          currency: input.currency,
          opening_balance: input.openingBalance,
        })
        const box = response.data
        return {
          id: box.id,
          schoolId: box.establishment_id,
          name: box.name,
          channel: box.channel,
          currency: box.currency,
          status: box.status,
          openingBalance: Number(box.opening_balance),
          todayOpeningBalance: Number(box.today_opening_balance),
          openedAt: box.opened_at ?? undefined,
          closedAt: box.closed_at ?? undefined,
          lastCountedBalance: box.last_counted_balance === null ? undefined : Number(box.last_counted_balance),
          balance: Number(box.balance),
          todayIn: Number(box.today_in),
          todayOut: Number(box.today_out),
          todayTheoreticalBalance: Number(box.today_theoretical_balance),
        }
      },
      () => {
        const box: CashboxRow = {
          id: demoId('cashbox'),
          schoolId,
          name: input.name.trim(),
          channel: input.channel,
          currency: input.currency,
          status: 'fermee',
          openingBalance: input.openingBalance,
          todayOpeningBalance: input.openingBalance,
          balance: input.openingBalance,
          todayIn: 0,
          todayOut: 0,
          todayTheoreticalBalance: input.openingBalance,
        }
        demoDb().cashboxes.push(box)
        audit('Caisse créée', box.name, schoolId, actor)
        return box
      },
    ),
}
