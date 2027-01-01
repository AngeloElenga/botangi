<?php

namespace App\Services;

use App\Models\SchoolFeeMobileTransaction;
use App\Models\StudentEnrollment;
use App\Models\StudentFeeCharge;
use App\Models\User;
use App\Payments\SchoolFeeGatewayInterface;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class SchoolFeePaymentService
{
    public function __construct(
        private readonly SchoolFeeGatewayInterface $gateway,
        private readonly ReceiptNumberGenerator $receiptNumbers,
        private readonly FinancialDerogationService $derogations,
    ) {}

    /**
     * @param  array<int, array{charge_id: int, amount_applied: numeric-string|int|float}>  $allocationInputs
     */
    public function initiate(
        StudentEnrollment $enrollment,
        User $parent,
        string $operator,
        string $payerPhone,
        string $currency,
        array $allocationInputs,
        string $idempotencyKey,
    ): SchoolFeeMobileTransaction {
        $establishment = $enrollment->establishment;
        $schoolYear = $enrollment->schoolYear;
        if (! $enrollment->is_current || ! $schoolYear?->is_current) {
            throw ValidationException::withMessages(['student' => ['Seuls les frais de l’inscription active de l’année scolaire en cours peuvent être payés.']]);
        }

        $settings = $establishment->schoolFeeMobilePaymentSetting()->firstOrCreate([], [
            'settlement_mode' => 'COLLECTE_BOTANGI',
            'gateway_driver' => config('services.school_fee_payment.driver', 'fake'),
        ]);
        if ($settings->settlement_mode === 'MARCHAND_ETABLISSEMENT' && empty($settings->merchant_credentials)) {
            throw ValidationException::withMessages(['payment' => ['L’établissement doit d’abord configurer ses identifiants marchands.']]);
        }

        usort($allocationInputs, fn (array $left, array $right): int => $left['charge_id'] <=> $right['charge_id']);
        $fingerprint = hash('sha256', json_encode([
            'enrollment_id' => (string) $enrollment->getKey(),
            'operator' => $operator,
            'payer_phone' => trim($payerPhone),
            'currency' => $currency,
            'allocations' => array_map(fn (array $allocation): array => [
                'charge_id' => (string) $allocation['charge_id'],
                'amount_applied' => number_format((float) $allocation['amount_applied'], 2, '.', ''),
            ], $allocationInputs),
        ], JSON_THROW_ON_ERROR));

        [$transaction, $created] = DB::transaction(function () use ($allocationInputs, $currency, $enrollment, $establishment, $fingerprint, $idempotencyKey, $operator, $parent, $payerPhone, $settings): array {
            $existing = $establishment->schoolFeeMobileTransactions()
                ->where('parent_user_id', $parent->getKey())
                ->where('idempotency_key', $idempotencyKey)
                ->lockForUpdate()
                ->first();

            if ($existing instanceof SchoolFeeMobileTransaction) {
                if (! hash_equals($existing->request_fingerprint, $fingerprint)) {
                    throw ValidationException::withMessages(['idempotency_key' => ['Cette clé a déjà été utilisée pour une autre demande de paiement.']]);
                }

                return [$existing, false];
            }

            $chargeIds = array_map(fn (array $allocation): int => (int) $allocation['charge_id'], $allocationInputs);
            $charges = $establishment->studentFeeCharges()
                ->where('student_enrollment_id', $enrollment->getKey())
                ->whereIn('id', $chargeIds)
                ->whereNull('superseded_at')
                ->with(['student', 'enrollment.classroom.academicStructureNode.parent.parent.parent.parent.parent'])
                ->withSum('adjustments as adjustment_amount', 'amount')
                ->orderBy('id')
                ->lockForUpdate()
                ->get()
                ->keyBy(fn (StudentFeeCharge $charge): string => (string) $charge->getKey());

            if ($charges->count() !== count($chargeIds) || count($chargeIds) !== count(array_unique($chargeIds))) {
                throw ValidationException::withMessages(['allocations' => ['Un ou plusieurs frais ne font pas partie de cette inscription.']]);
            }

            $needsConversion = $charges->contains(fn (StudentFeeCharge $charge): bool => $charge->currency !== $currency);
            $exchangeRate = null;
            $exchangeRateDate = null;
            if ($needsConversion) {
                $exchangeRateDate = now('Africa/Kinshasa')->toDateString();
                $exchangeRate = (float) $establishment->exchangeRates()
                    ->where('effective_date', $exchangeRateDate)
                    ->lockForUpdate()
                    ->value('cdf_per_usd');
                if ($exchangeRate <= 0) {
                    throw ValidationException::withMessages(['currency' => ['Aucun taux de change valide de cet établissement n’est disponible pour aujourd’hui.']]);
                }
            }

            $payloadAllocations = [];
            $amountReceived = 0.0;
            foreach ($allocationInputs as $input) {
                $charge = $charges->get((string) $input['charge_id']);
                $amountApplied = round((float) $input['amount_applied'], 2, PHP_ROUND_HALF_UP);
                $paid = (float) $charge->paymentAllocations()
                    ->whereHas('payment', fn ($query) => $query->where('status', 'valide'))
                    ->sum('amount_applied');
                $remaining = round((float) $charge->amount - (float) $charge->discount - (float) ($charge->adjustment_amount ?? 0) - $paid, 2);
                if ($amountApplied <= 0 || $amountApplied > $remaining) {
                    throw ValidationException::withMessages(['allocations' => ['Chaque montant doit être positif et ne peut pas dépasser le solde restant du frais.']]);
                }

                $amountReceived += $this->convert($amountApplied, $charge->currency, $currency, (float) $exchangeRate);
                $payloadAllocations[] = [
                    'charge_id' => (int) $charge->getKey(),
                    'amount_applied' => number_format($amountApplied, 2, '.', ''),
                    'currency_applied' => $charge->currency,
                ];
            }

            $transaction = $establishment->schoolFeeMobileTransactions()->create([
                'student_enrollment_id' => $enrollment->getKey(),
                'parent_user_id' => $parent->getKey(),
                'reference' => 'BMM-'.now('Africa/Kinshasa')->format('ymd').'-'.strtoupper(Str::random(8)),
                'idempotency_key' => $idempotencyKey,
                'request_fingerprint' => $fingerprint,
                'operator' => $operator,
                'payer_phone' => trim($payerPhone),
                'amount' => number_format($amountReceived, 2, '.', ''),
                'currency' => $currency,
                'settlement_mode' => $settings->settlement_mode,
                'gateway_driver' => $settings->gateway_driver,
                'status' => 'EN_ATTENTE_CONFIRMATION',
                'allocation_payload' => ['allocations' => $payloadAllocations],
                'exchange_rate' => $exchangeRate,
                'exchange_rate_date' => $exchangeRateDate,
                'exchange_rate_scope' => $exchangeRate === null ? null : 'etablissement',
                'remittance_status' => $settings->settlement_mode === 'COLLECTE_BOTANGI' ? 'A_REVERSER' : 'NON_CONCERNE',
            ]);

            return [$transaction, true];
        }, 3);

        if ($created) {
            try {
                $transaction->update(['gateway_transaction_id' => $this->gateway->initiate($transaction)]);
            } catch (\Throwable $exception) {
                $transaction->update(['status' => 'ECHOUEE', 'failure_reason' => 'La passerelle n’a pas pu initier la demande.']);
                throw $exception;
            }
        }

        return $transaction->load(['enrollment.student', 'establishment', 'receipt']);
    }

    public function confirm(SchoolFeeMobileTransaction $transaction, User $actor): SchoolFeeMobileTransaction
    {
        $confirmed = DB::transaction(function () use ($actor, $transaction): SchoolFeeMobileTransaction {
            $locked = SchoolFeeMobileTransaction::query()
                ->whereKey($transaction->getKey())
                ->lockForUpdate()
                ->firstOrFail();
            if ($locked->status === 'CONFIRMEE') {
                return $locked->load(['enrollment.student', 'establishment', 'receipt']);
            }
            if ($locked->status !== 'EN_ATTENTE_CONFIRMATION') {
                throw ValidationException::withMessages(['payment' => ['Cette transaction n’est plus en attente de confirmation.']]);
            }

            $enrollment = StudentEnrollment::query()
                ->whereKey($locked->student_enrollment_id)
                ->where('establishment_id', $locked->establishment_id)
                ->lockForUpdate()
                ->firstOrFail();
            $allocationInputs = $locked->allocation_payload['allocations'] ?? [];
            $chargeIds = array_map(fn (array $allocation): int => (int) $allocation['charge_id'], $allocationInputs);
            $charges = $enrollment->establishment->studentFeeCharges()
                ->where('student_enrollment_id', $enrollment->getKey())
                ->whereIn('id', $chargeIds)
                ->whereNull('superseded_at')
                ->with(['student', 'enrollment.classroom.academicStructureNode.parent.parent.parent.parent.parent'])
                ->withSum('adjustments as adjustment_amount', 'amount')
                ->orderBy('id')
                ->lockForUpdate()
                ->get()
                ->keyBy(fn (StudentFeeCharge $charge): string => (string) $charge->getKey());

            if ($charges->count() !== count($chargeIds)) {
                throw ValidationException::withMessages(['payment' => ['Les frais de cette transaction ne sont plus disponibles.']]);
            }

            foreach ($allocationInputs as $allocation) {
                $charge = $charges->get((string) $allocation['charge_id']);
                $paid = (float) $charge->paymentAllocations()
                    ->whereHas('payment', fn ($query) => $query->where('status', 'valide'))
                    ->sum('amount_applied');
                $remaining = round((float) $charge->amount - (float) $charge->discount - (float) ($charge->adjustment_amount ?? 0) - $paid, 2);
                if ((float) $allocation['amount_applied'] > $remaining) {
                    throw ValidationException::withMessages(['payment' => ['Le solde des frais a changé pendant la demande. Vérifiez la situation avant de confirmer.']]);
                }
            }

            $firstAllocation = $allocationInputs[0];
            $firstCharge = $charges->get((string) $firstAllocation['charge_id']);
            $student = $firstCharge->student;
            $receiptNumber = $this->receiptNumbers->allocate($enrollment->establishment);
            $payment = $enrollment->establishment->studentFeePayments()->create([
                'school_year_id' => $enrollment->school_year_id,
                'school_fee_id' => $firstCharge->school_fee_id,
                'student_fee_charge_id' => $firstCharge->getKey(),
                'student_id' => $enrollment->student_id,
                'student_name_snapshot' => trim(implode(' ', array_filter([$student->last_name, $student->post_name, $student->first_name]))),
                'student_matricule_snapshot' => $student->matricule,
                'class_name_snapshot' => $firstCharge->enrollment?->classroom?->full_name,
                'cashbox_id' => null,
                'receipt_no' => $receiptNumber['receipt_no'],
                'receipt_sequence' => $receiptNumber['sequence'],
                'idempotency_key' => $locked->idempotency_key,
                'request_fingerprint' => $locked->request_fingerprint,
                'amount_received' => $locked->amount,
                'currency_received' => $locked->currency,
                'amount_applied' => $firstAllocation['amount_applied'],
                'currency_applied' => $firstAllocation['currency_applied'],
                'exchange_rate' => $locked->exchange_rate,
                'exchange_rate_date' => $locked->exchange_rate_date,
                'exchange_rate_scope' => $locked->exchange_rate_scope,
                'channel' => 'mobile_money',
                'reference' => $locked->gateway_transaction_id ?? $locked->reference,
                'status' => 'valide',
                'paid_at' => now('Africa/Kinshasa'),
                'recorded_by_user_id' => $actor->getKey(),
            ]);

            foreach ($allocationInputs as $allocation) {
                $payment->allocations()->create([
                    'student_fee_charge_id' => $allocation['charge_id'],
                    'amount_applied' => $allocation['amount_applied'],
                    'currency_applied' => $allocation['currency_applied'],
                ]);
            }

            $locked->update([
                'status' => 'CONFIRMEE',
                'receipt_id' => $payment->getKey(),
                'confirmed_at' => now('Africa/Kinshasa'),
            ]);
            $this->derogations->honorIfSettled($enrollment);

            return $locked->load(['enrollment.student', 'establishment', 'receipt']);
        }, 3);

        return $confirmed;
    }

    public function fail(SchoolFeeMobileTransaction $transaction, string $reason): SchoolFeeMobileTransaction
    {
        return DB::transaction(function () use ($reason, $transaction): SchoolFeeMobileTransaction {
            $locked = SchoolFeeMobileTransaction::query()->whereKey($transaction->getKey())->lockForUpdate()->firstOrFail();
            if ($locked->status === 'CONFIRMEE') {
                return $locked;
            }
            if ($locked->status === 'EN_ATTENTE_CONFIRMATION') {
                $locked->update(['status' => 'ECHOUEE', 'failure_reason' => $reason]);
            }

            return $locked;
        }, 3);
    }

    private function convert(float $amount, string $from, string $to, float $rate): float
    {
        if ($from === $to) {
            return round($amount, 2, PHP_ROUND_HALF_UP);
        }
        if ($rate <= 0) {
            throw ValidationException::withMessages(['currency' => ['Un taux de change positif est requis pour ce paiement.']]);
        }

        return round($from === 'USD' ? $amount * $rate : $amount / $rate, 2, PHP_ROUND_HALF_UP);
    }
}
