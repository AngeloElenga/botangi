import { apiClient } from '@/lib/api/client'
import { run } from '@/lib/api/run'
import { demoDb, demoId, nowIso } from '@/lib/demo/db'
import { cashboxBalance } from '@/lib/demo/metrics'
import { formatMoney } from '@/lib/utils/format'
import type { Cashbox, CashMovement, Currency, EstablishmentExchangeRate, Expense, ExpenseCategory, Fee, PaymentChannel, StudentPayment } from '@/types/domain'

export interface FeeRow extends Fee {
  categoryLabel: string
  classLabels: string
  expected: number
  collected: number
}

export interface BalanceRow {
  rowId: string
  studentId: string
  name: string
  matricule: string
  className: string
  currency: Currency
  due: number
  paid: number
  balance: number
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
  todayIn: number
  todayOut: number
}

interface ApiFee {
  id: string
  establishment_id: string
  school_year_id: string
  category_label: string
  label: string
  amount: string
  currency: Currency
  class_ids: 'all' | string[]
  class_labels: string
  period_label: string
  year_id: string
  expected: string
  collected: string
}

interface ApiBalance {
  student_id: string
  name: string
  matricule: string
  class_name: string
  currency: Currency
  due: string
  paid: string
  balance: string
  state: BalanceRow['state']
}

interface ApiStudentCharge {
  id: string
  label: string
  due: string
  paid: string
  remaining: string
  currency: Currency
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
}

function mapApiFee(fee: ApiFee): FeeRow {
  return {
    id: fee.id,
    schoolId: fee.establishment_id,
    categoryLabel: fee.category_label,
    label: fee.label,
    amount: Number(fee.amount),
    currency: fee.currency,
    classIds: fee.class_ids,
    classLabels: fee.class_labels,
    periodLabel: fee.period_label,
    yearId: fee.year_id,
    expected: Number(fee.expected),
    collected: Number(fee.collected),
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

  createFee: (schoolId: string, input: { categoryLabel: string; label: string; amount: number; currency: Currency; periodLabel: string; idempotencyKey: string }, actor: string) =>
    run(
      async () => {
        const response = await apiClient.post<{ data: ApiFee }>(`/v1/establishments/${schoolId}/fees`, {
          category_label: input.categoryLabel,
          label: input.label,
          amount: input.amount,
          currency: input.currency,
          period_label: input.periodLabel,
          idempotency_key: input.idempotencyKey,
        })
        return mapApiFee(response.data)
      },
      () => {
        const db = demoDb()
        if (!(input.amount > 0)) throw new Error('Le montant doit être supérieur à zéro.')
        const year = db.years.find((y) => y.schoolId === schoolId && y.status === 'en_cours')!
        const category = db.feeCategories.find((item) => item.schoolId === schoolId && item.label.toLocaleLowerCase() === input.categoryLabel.toLocaleLowerCase())
        const fee: Fee = { id: demoId('fee'), schoolId, categoryId: category?.id, categoryLabel: input.categoryLabel, label: input.label, amount: input.amount, currency: input.currency, classIds: 'all', periodLabel: input.periodLabel, yearId: year.id }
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
        return response.data.map((row) => ({
          rowId: `${row.student_id}-${row.currency}`,
          studentId: row.student_id,
          name: row.name,
          matricule: row.matricule,
          className: row.class_name,
          currency: row.currency,
          due: Number(row.due),
          paid: Number(row.paid),
          balance: Number(row.balance),
          state: row.state,
        }))
      },
      (): BalanceRow[] => {
        const db = demoDb()
        return db.students
          .filter((s) => s.schoolId === schoolId && s.status === 'actif')
          .flatMap((s) => {
            const currencies = [...new Set(db.charges.filter((c) => c.studentId === s.id).map((c) => c.currency))]
            return currencies.map((currency) => {
            const due = db.charges.filter((c) => c.studentId === s.id && c.currency === currency).reduce((sum, c) => sum + c.amount - c.discount, 0)
            const paid = db.payments.filter((p) => p.studentId === s.id && p.status === 'valide').reduce((sum, p) => sum + (p.currencyApplied === currency ? p.amountApplied ?? p.amount : 0), 0)
            const balance = due - paid
            return {
              rowId: `${s.id}-${currency}`,
              studentId: s.id,
              name: `${s.lastName} ${s.postName} ${s.firstName}`,
              matricule: s.matricule,
              className: db.classes.find((c) => c.id === s.classId)?.name ?? '',
              currency,
              due,
              paid,
              balance,
              state: balance <= 0 ? 'solde' : paid > 0 ? 'partiel' : 'impaye',
            }
            })
          })
      },
    ),

  studentCharges: (schoolId: string, studentId: string) =>
    run(
      async () => {
        const response = await apiClient.get<{ data: ApiStudentCharge[] }>(`/v1/establishments/${schoolId}/students/${studentId}/charges`)
        return response.data.map((charge) => ({ ...charge, due: Number(charge.due), paid: Number(charge.paid), remaining: Number(charge.remaining) }))
      },
      () => {
        const db = demoDb()
        return db.charges
          .filter((c) => c.studentId === studentId && c.schoolId === schoolId)
          .map((c) => {
            const due = c.amount - c.discount
            const paid = db.payments.filter((p) => p.chargeId === c.id && p.status === 'valide' && p.currencyApplied === c.currency).reduce((s, p) => s + (p.amountApplied ?? p.amount), 0)
            return { id: c.id, label: db.fees.find((f) => f.id === c.feeId)?.label ?? '', due, paid, remaining: due - paid, currency: c.currency }
          })
      },
      120,
    ),

  payments: (schoolId: string) =>
    run(
      async () => {
        const response = await apiClient.get<{ data: ApiSchoolPayment[] }>(`/v1/establishments/${schoolId}/payments`)
        return response.data.map(mapApiPayment)
      },
      (): PaymentRow[] => {
        const db = demoDb()
        return db.payments
          .filter((p) => p.schoolId === schoolId)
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

  collect: (schoolId: string, input: { studentId: string; chargeId: string; amount: number; currency: Currency; channel: PaymentChannel; idempotencyKey: string; cashboxId?: string; reference?: string }, actor: string) =>
    run(
      async () => {
        const response = await apiClient.post<{ data: ApiSchoolPayment }>(`/v1/establishments/${schoolId}/payments`, {
          student_id: input.studentId,
          charge_id: input.chargeId,
          amount: input.amount,
          currency: input.currency,
          channel: input.channel,
          reference: input.reference,
          idempotency_key: input.idempotencyKey,
        })
        return mapApiPayment(response.data)
      },
      () => {
        const db = demoDb()
        const charge = db.charges.find((c) => c.id === input.chargeId && c.studentId === input.studentId && c.schoolId === schoolId)
        if (!charge) throw new Error('Frais introuvable pour cet élève.')
        const box = db.cashboxes.find((item) => item.schoolId === schoolId && item.channel === input.channel && item.currency === input.currency && item.status === 'ouverte')
        if (!box) throw new Error(`Aucune caisse ouverte en ${input.currency} pour ce canal.`)
        const paid = db.payments.filter((p) => p.chargeId === charge.id && p.status === 'valide').reduce((s, p) => s + (p.currencyApplied === charge.currency ? p.amountApplied ?? p.amount : 0), 0)
        const remaining = charge.amount - charge.discount - paid
        if (!(input.amount > 0)) throw new Error('Le montant doit être supérieur à zéro.')
        let amountApplied = input.amount
        let exchangeRate: number | null = null
        let exchangeRateDate: string | null = null
        let exchangeRateScope: string | null = null
        if (input.currency !== charge.currency) {
          exchangeRateDate = db.today
          exchangeRate = db.exchangeRates.find((rate) => rate.schoolId === schoolId && rate.effectiveDate === exchangeRateDate)?.cdfPerUsd ?? null
          if (!exchangeRate) throw new Error('Aucun taux USD/CDF de cet établissement n’est enregistré pour aujourd’hui. Saisissez le taux du jour avant de convertir ce paiement.')
          amountApplied = charge.currency === 'USD' ? Math.round((input.amount / exchangeRate) * 100) / 100 : Math.round(input.amount * exchangeRate * 100) / 100
        }
        if (amountApplied > remaining + 0.001) throw new Error(`Le montant converti dépasse le reste à payer (${formatMoney(remaining, charge.currency)}).`)
        if (input.channel !== 'especes' && !input.reference?.trim()) throw new Error('Une référence de transaction est requise pour ce canal.')
        const school = db.schools.find((s) => s.id === schoolId)!
        const receiptNo = `${school.code}-R${String(db.payments.filter((p) => p.schoolId === schoolId).length + 1).padStart(5, '0')}`
        const payment: StudentPayment = { id: demoId('pay'), schoolId, studentId: input.studentId, chargeId: charge.id, amount: input.amount, currency: input.currency, amountApplied, currencyApplied: charge.currency, exchangeRate, exchangeRateDate, exchangeRateScope, channel: input.channel, cashboxId: box.id, reference: input.reference, receiptNo, date: nowIso(), recordedBy: actor, status: 'valide' }
        db.payments.push(payment)
        db.cashMovements.push({ id: demoId('mv'), schoolId, cashboxId: box.id, direction: 'entree', amount: input.amount, label: `Paiement ${db.fees.find((f) => f.id === charge.feeId)?.label ?? ''}`, source: 'paiement_eleve', sourceRef: payment.id, date: payment.date, actor, status: 'valide' })
        audit('Paiement encaissé', `${receiptNo} — ${input.amount} ${input.currency}`, schoolId, actor)
        return payment
      },
    ),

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
      () => apiClient.get<(ExpenseCategory & { spent: number })[]>(`/schools/${schoolId}/expense-categories`),
      () => {
        const db = demoDb()
        return db.expenseCategories
          .filter((c) => c.schoolId === schoolId)
          .map((c) => ({ ...c, spent: db.expenses.filter((e) => e.categoryId === c.id).reduce((s, e) => s + e.paidAmount, 0) }))
      },
    ),

  expenses: (schoolId: string) =>
    run(
      () => apiClient.get<ExpenseRow[]>(`/schools/${schoolId}/expenses`),
      (): ExpenseRow[] => {
        const db = demoDb()
        return db.expenses
          .filter((e) => e.schoolId === schoolId)
          .map((e) => ({ ...e, categoryLabel: db.expenseCategories.find((c) => c.id === e.categoryId)?.label ?? '' }))
          .sort((a, b) => b.date.localeCompare(a.date))
      },
    ),

  createExpense: (schoolId: string, input: Pick<Expense, 'categoryId' | 'description' | 'beneficiary' | 'amount' | 'date' | 'attachmentName'>, submit: boolean, actor: string) =>
    run(
      () => apiClient.post<Expense>(`/schools/${schoolId}/expenses`, { ...input, submit }),
      () => {
        const db = demoDb()
        if (!(input.amount > 0)) throw new Error('Le montant doit être supérieur à zéro.')
        const school = db.schools.find((s) => s.id === schoolId)!
        const e: Expense = {
          ...input,
          id: demoId('dep'),
          schoolId,
          reference: `DEP-${school.code}-${String(db.expenses.filter((x) => x.schoolId === schoolId).length + 1).padStart(4, '0')}`,
          currency: 'USD',
          status: submit ? 'en_attente' : 'brouillon',
          paidAmount: 0,
          history: [{ at: nowIso(), actor, action: submit ? 'Créée et soumise' : 'Créée (brouillon)' }],
        }
        db.expenses.push(e)
        audit('Dépense créée', e.reference, schoolId, actor)
        return e
      },
    ),

  transitionExpense: (schoolId: string, expenseId: string, action: 'submit' | 'approve' | 'reject' | 'cancel', note: string, actor: string) =>
    run(
      () => apiClient.post<Expense>(`/schools/${schoolId}/expenses/${expenseId}/${action}`, { note }),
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

  payExpense: (schoolId: string, expenseId: string, amount: number, cashboxId: string, actor: string) =>
    run(
      () => apiClient.post<Expense>(`/schools/${schoolId}/expenses/${expenseId}/pay`, { amount, cashbox_id: cashboxId }),
      () => {
        const db = demoDb()
        const e = db.expenses.find((x) => x.id === expenseId && x.schoolId === schoolId)
        if (!e) throw new Error('Dépense introuvable.')
        if (e.status !== 'approuvee' && e.status !== 'partiellement_payee') throw new Error('Seule une dépense approuvée peut être payée.')
        const box = requireOpenBox(schoolId, cashboxId)
        const remaining = e.amount - e.paidAmount
        if (!(amount > 0) || amount > remaining + 0.001) throw new Error(`Le montant doit être compris entre 0 et ${remaining.toFixed(2)} USD.`)
        if (cashboxBalance(box.id) < amount) throw new Error(`Solde insuffisant dans « ${box.name} ».`)
        e.paidAmount += amount
        e.status = e.paidAmount >= e.amount ? 'payee' : 'partiellement_payee'
        e.history.push({ at: nowIso(), actor, action: `Paiement de ${amount} USD (${box.name})` })
        db.cashMovements.push({ id: demoId('mv'), schoolId, cashboxId: box.id, direction: 'sortie', amount, label: e.description, source: 'depense', sourceRef: e.id, date: nowIso(), actor, status: 'valide' })
        audit('Dépense payée', `${e.reference} — ${amount} USD`, schoolId, actor)
        return e
      },
    ),

  /* ---------- Cash ---------- */
  cashboxes: (schoolId: string) =>
    run(
      () => apiClient.get<CashboxRow[]>(`/schools/${schoolId}/cashboxes`),
      (): CashboxRow[] => {
        const db = demoDb()
        return db.cashboxes
          .filter((c) => c.schoolId === schoolId)
          .map((c) => {
            const today = db.cashMovements.filter((m) => m.cashboxId === c.id && m.status === 'valide' && m.date.startsWith(db.today) && m.source !== 'ouverture')
            return {
              ...c,
              balance: cashboxBalance(c.id),
              todayIn: today.filter((m) => m.direction === 'entree').reduce((s, m) => s + m.amount, 0),
              todayOut: today.filter((m) => m.direction === 'sortie').reduce((s, m) => s + m.amount, 0),
            }
          })
      },
    ),

  movements: (schoolId: string, cashboxId?: string) =>
    run(
      () => apiClient.get<(CashMovement & { cashboxName: string })[]>(`/schools/${schoolId}/cash-movements`, { query: { cashbox_id: cashboxId } }),
      () => {
        const db = demoDb()
        return db.cashMovements
          .filter((m) => m.schoolId === schoolId && (!cashboxId || m.cashboxId === cashboxId))
          .map((m) => ({ ...m, cashboxName: db.cashboxes.find((c) => c.id === m.cashboxId)?.name ?? '' }))
          .sort((a, b) => b.date.localeCompare(a.date))
      },
    ),

  openCashbox: (schoolId: string, cashboxId: string, actor: string) =>
    run(
      () => apiClient.post<void>(`/schools/${schoolId}/cashboxes/${cashboxId}/open`),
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
      () => apiClient.post<{ difference: number }>(`/schools/${schoolId}/cashboxes/${cashboxId}/close`, { counted, note }),
      () => {
        const db = demoDb()
        const box = db.cashboxes.find((c) => c.id === cashboxId && c.schoolId === schoolId)!
        if (box.status !== 'ouverte') throw new Error('Cette caisse est déjà fermée.')
        if (!(counted >= 0)) throw new Error('Le montant compté est invalide.')
        const theoretical = cashboxBalance(box.id)
        const difference = Math.round((counted - theoretical) * 100) / 100
        if (difference !== 0 && !note.trim()) throw new Error('Un écart a été constaté : un commentaire est obligatoire.')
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
}
