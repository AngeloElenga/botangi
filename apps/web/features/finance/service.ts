import { apiClient } from '@/lib/api/client'
import { run } from '@/lib/api/run'
import { demoDb, demoId, nowIso } from '@/lib/demo/db'
import { cashboxBalance } from '@/lib/demo/metrics'
import type { Cashbox, CashMovement, EstablishmentExchangeRate, Expense, ExpenseCategory, Fee, FeeCategory, PaymentChannel, StudentPayment } from '@/types/domain'

export interface FeeRow extends Fee {
  categoryLabel: string
  classLabels: string
  expected: number
  collected: number
}

export interface BalanceRow {
  studentId: string
  name: string
  matricule: string
  className: string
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

/**
 * Endpoint hypotheses (school revenue, distinct from BOTANGI billing):
 *  GET /schools/{id}/fees  /fee-categories  /balances  /payments
 *  POST /schools/{id}/payments          { student_id, charge_id, amount, channel, cashbox_id, reference }
 *  POST /schools/{id}/payments/{pid}/cancel  { reason }
 *  GET/POST /schools/{id}/expenses       POST /schools/{id}/expenses/{eid}/submit|approve|reject|pay|cancel
 *  GET /schools/{id}/cashboxes  /cash-movements
 *  POST /schools/{id}/cashboxes/{cid}/open|close|adjust
 */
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

  feeCategories: (schoolId: string) => run(() => apiClient.get<FeeCategory[]>(`/schools/${schoolId}/fee-categories`), () => demoDb().feeCategories.filter((c) => c.schoolId === schoolId)),

  fees: (schoolId: string) =>
    run(
      () => apiClient.get<FeeRow[]>(`/schools/${schoolId}/fees`),
      (): FeeRow[] => {
        const db = demoDb()
        return db.fees
          .filter((f) => f.schoolId === schoolId)
          .map((f) => {
            const charges = db.charges.filter((c) => c.feeId === f.id)
            const chargeIds = new Set(charges.map((c) => c.id))
            return {
              ...f,
              categoryLabel: db.feeCategories.find((c) => c.id === f.categoryId)?.label ?? '',
              classLabels: f.classIds === 'all' ? 'Toutes les classes' : f.classIds.map((id) => db.classes.find((c) => c.id === id)?.name).filter(Boolean).join(', '),
              expected: charges.reduce((s, c) => s + c.amount - c.discount, 0),
              collected: db.payments.filter((p) => chargeIds.has(p.chargeId) && p.status === 'valide').reduce((s, p) => s + p.amount, 0),
            }
          })
      },
    ),

  createFee: (schoolId: string, input: Pick<Fee, 'categoryId' | 'label' | 'amount' | 'classIds' | 'periodLabel'>, actor: string) =>
    run(
      () => apiClient.post<Fee>(`/schools/${schoolId}/fees`, input),
      () => {
        const db = demoDb()
        if (!(input.amount > 0)) throw new Error('Le montant doit être supérieur à zéro.')
        const year = db.years.find((y) => y.schoolId === schoolId && y.status === 'en_cours')!
        const fee: Fee = { ...input, id: demoId('fee'), schoolId, currency: 'USD', yearId: year.id }
        db.fees.push(fee)
        db.students
          .filter((s) => s.schoolId === schoolId && s.status === 'actif' && (fee.classIds === 'all' || fee.classIds.includes(s.classId)))
          .forEach((s) => db.charges.push({ id: demoId('ch'), schoolId, studentId: s.id, feeId: fee.id, amount: fee.amount, discount: 0, currency: 'USD' }))
        audit('Frais créé', `${fee.label} — ${fee.amount} USD`, schoolId, actor)
        return fee
      },
    ),

  balances: (schoolId: string) =>
    run(
      () => apiClient.get<BalanceRow[]>(`/schools/${schoolId}/balances`),
      (): BalanceRow[] => {
        const db = demoDb()
        return db.students
          .filter((s) => s.schoolId === schoolId && s.status === 'actif')
          .map((s) => {
            const due = db.charges.filter((c) => c.studentId === s.id).reduce((sum, c) => sum + c.amount - c.discount, 0)
            const paid = db.payments.filter((p) => p.studentId === s.id && p.status === 'valide').reduce((sum, p) => sum + p.amount, 0)
            const balance = due - paid
            return {
              studentId: s.id,
              name: `${s.lastName} ${s.postName} ${s.firstName}`,
              matricule: s.matricule,
              className: db.classes.find((c) => c.id === s.classId)?.name ?? '',
              due,
              paid,
              balance,
              state: balance <= 0 ? 'solde' : paid > 0 ? 'partiel' : 'impaye',
            }
          })
      },
    ),

  studentCharges: (schoolId: string, studentId: string) =>
    run(
      () => apiClient.get<{ id: string; label: string; due: number; paid: number; remaining: number }[]>(`/schools/${schoolId}/students/${studentId}/charges`),
      () => {
        const db = demoDb()
        return db.charges
          .filter((c) => c.studentId === studentId && c.schoolId === schoolId)
          .map((c) => {
            const due = c.amount - c.discount
            const paid = db.payments.filter((p) => p.chargeId === c.id && p.status === 'valide').reduce((s, p) => s + p.amount, 0)
            return { id: c.id, label: db.fees.find((f) => f.id === c.feeId)?.label ?? '', due, paid, remaining: due - paid }
          })
      },
      120,
    ),

  payments: (schoolId: string) =>
    run(
      () => apiClient.get<PaymentRow[]>(`/schools/${schoolId}/payments`),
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

  collect: (schoolId: string, input: { studentId: string; chargeId: string; amount: number; channel: PaymentChannel; cashboxId: string; reference?: string }, actor: string) =>
    run(
      () => apiClient.post<StudentPayment>(`/schools/${schoolId}/payments`, input),
      () => {
        const db = demoDb()
        const box = requireOpenBox(schoolId, input.cashboxId)
        if (box.channel !== input.channel) throw new Error(`Le canal choisi ne correspond pas à la caisse « ${box.name} ».`)
        const charge = db.charges.find((c) => c.id === input.chargeId && c.studentId === input.studentId && c.schoolId === schoolId)
        if (!charge) throw new Error('Frais introuvable pour cet élève.')
        const paid = db.payments.filter((p) => p.chargeId === charge.id && p.status === 'valide').reduce((s, p) => s + p.amount, 0)
        const remaining = charge.amount - charge.discount - paid
        if (!(input.amount > 0)) throw new Error('Le montant doit être supérieur à zéro.')
        if (input.amount > remaining + 0.001) throw new Error(`Le montant dépasse le reste à payer (${remaining.toFixed(2)} USD).`)
        if (input.channel !== 'especes' && !input.reference?.trim()) throw new Error('Une référence de transaction est requise pour ce canal.')
        const school = db.schools.find((s) => s.id === schoolId)!
        const receiptNo = `${school.code}-R${String(db.payments.filter((p) => p.schoolId === schoolId).length + 1).padStart(5, '0')}`
        const payment: StudentPayment = { id: demoId('pay'), schoolId, studentId: input.studentId, chargeId: charge.id, amount: input.amount, currency: 'USD', channel: input.channel, cashboxId: box.id, reference: input.reference, receiptNo, date: nowIso(), recordedBy: actor, status: 'valide' }
        db.payments.push(payment)
        db.cashMovements.push({ id: demoId('mv'), schoolId, cashboxId: box.id, direction: 'entree', amount: input.amount, label: `Paiement ${db.fees.find((f) => f.id === charge.feeId)?.label ?? ''}`, source: 'paiement_eleve', sourceRef: payment.id, date: payment.date, actor, status: 'valide' })
        audit('Paiement encaissé', `${receiptNo} — ${input.amount} USD`, schoolId, actor)
        return payment
      },
    ),

  cancelPayment: (schoolId: string, paymentId: string, reason: string, actor: string) =>
    run(
      () => apiClient.post<void>(`/schools/${schoolId}/payments/${paymentId}/cancel`, { reason }),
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
