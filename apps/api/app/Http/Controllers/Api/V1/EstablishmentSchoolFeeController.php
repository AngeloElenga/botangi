<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\ApplySchoolFeesToEnrollmentAction;
use App\Http\Controllers\Controller;
use App\Models\Establishment;
use App\Models\SchoolFee;
use App\Models\SchoolYear;
use App\Models\Student;
use App\Models\StudentFeeCharge;
use App\Models\StudentFeePayment;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

class EstablishmentSchoolFeeController extends Controller
{
    public function index(Establishment $establishment): JsonResponse
    {
        $fees = $establishment->schoolFees()
            ->withSum('charges as expected_amount', 'amount')
            ->withSum('charges as discount_amount', 'discount')
            ->withSum(['payments as collected_amount' => fn (Builder $query): Builder => $query->where('status', 'valide')], 'amount_applied')
            ->orderByDesc('school_year_id')
            ->orderBy('id')
            ->get();

        return response()->json([
            'data' => $fees->map(fn (SchoolFee $fee): array => $this->feePayload($fee)),
        ]);
    }

    public function store(Request $request, Establishment $establishment, ApplySchoolFeesToEnrollmentAction $applySchoolFees): JsonResponse
    {
        $validated = $request->validate([
            'category_label' => ['required', 'string', 'max:120'],
            'label' => ['required', 'string', 'max:160'],
            'amount' => ['required', 'numeric', 'gt:0', 'max:999999999999.99', 'regex:/^\d{1,12}(?:\.\d{1,2})?$/'],
            'currency' => ['required', Rule::in(['USD', 'CDF'])],
            'period_label' => ['required', 'string', 'max:100'],
            'idempotency_key' => ['required', 'uuid'],
        ]);
        $fingerprint = $this->fingerprint([
            'category_label' => trim($validated['category_label']),
            'label' => trim($validated['label']),
            'amount' => number_format((float) $validated['amount'], 2, '.', ''),
            'currency' => $validated['currency'],
            'period_label' => trim($validated['period_label']),
        ]);

        [$fee, $created] = DB::transaction(function () use ($applySchoolFees, $establishment, $fingerprint, $request, $validated): array {
            $schoolYear = $establishment->schoolYears()
                ->where('is_current', true)
                ->lockForUpdate()
                ->first();

            if (! $schoolYear instanceof SchoolYear) {
                throw ValidationException::withMessages([
                    'school_year' => ['Définissez une année scolaire active avant de créer des frais.'],
                ]);
            }

            $existing = $establishment->schoolFees()
                ->where('idempotency_key', $validated['idempotency_key'])
                ->lockForUpdate()
                ->first();

            if ($existing instanceof SchoolFee) {
                $this->assertMatchingFingerprint($existing->request_fingerprint, $fingerprint);

                return [$existing, false];
            }

            $fee = $establishment->schoolFees()->create([
                'school_year_id' => $schoolYear->getKey(),
                'category_label' => trim($validated['category_label']),
                'label' => trim($validated['label']),
                'amount' => number_format((float) $validated['amount'], 2, '.', ''),
                'currency' => $validated['currency'],
                'period_label' => trim($validated['period_label']),
                'idempotency_key' => $validated['idempotency_key'],
                'request_fingerprint' => $fingerprint,
                'created_by_user_id' => $request->user()?->getAuthIdentifier(),
            ]);

            $enrollments = $schoolYear->studentEnrollments()
                ->where('is_current', true)
                ->whereHas('student', fn (Builder $query): Builder => $query->where('status', 'actif'))
                ->with('student')
                ->get();

            foreach ($enrollments as $enrollment) {
                $applySchoolFees->handle($schoolYear, $enrollment, $fee);
            }

            return [$fee, true];
        }, 3);

        $fee = $this->feeWithTotals($fee);

        return response()->json(
            ['data' => $this->feePayload($fee)],
            $created ? Response::HTTP_CREATED : Response::HTTP_OK,
        );
    }

    public function balances(Establishment $establishment): JsonResponse
    {
        $schoolYear = $establishment->schoolYears()->where('is_current', true)->first();

        if (! $schoolYear instanceof SchoolYear) {
            return response()->json(['data' => []]);
        }

        $charges = $establishment->studentFeeCharges()
            ->where('school_year_id', $schoolYear->getKey())
            ->whereHas('student', fn (Builder $query): Builder => $query->where('status', 'actif'))
            ->with(['student.enrollments' => function (Relation $query) use ($schoolYear): void {
                $query->where('school_year_id', $schoolYear->getKey())
                    ->where('is_current', true)
                    ->with('classroom');
            }])
            ->withSum(['payments as paid_amount' => fn (Builder $query): Builder => $query->where('status', 'valide')], 'amount_applied')
            ->orderBy('student_id')
            ->get();

        $rows = $charges->groupBy(fn (StudentFeeCharge $charge): string => $charge->student_id.'-'.$charge->currency)
            ->map(function (Collection $studentCharges): array {
                /** @var StudentFeeCharge $first */
                $first = $studentCharges->first();
                /** @var Student $student */
                $student = $first->student;
                $enrollment = $student->enrollments->first();
                $due = $studentCharges->sum(fn (StudentFeeCharge $charge): float => (float) $charge->amount - (float) $charge->discount);
                $paid = $studentCharges->sum(fn (StudentFeeCharge $charge): float => (float) ($charge->paid_amount ?? 0));
                $balance = max(0, round($due - $paid, 2));

                return [
                    'student_id' => (string) $student->getKey(),
                    'name' => trim($student->last_name.' '.($student->post_name ?? '').' '.$student->first_name),
                    'matricule' => $student->matricule,
                    'class_name' => $enrollment?->classroom?->name ?? '',
                    'currency' => $first->currency,
                    'due' => number_format($due, 2, '.', ''),
                    'paid' => number_format($paid, 2, '.', ''),
                    'balance' => number_format($balance, 2, '.', ''),
                    'state' => $balance <= 0 ? 'solde' : ($paid > 0 ? 'partiel' : 'impaye'),
                ];
            })
            ->values();

        return response()->json(['data' => $rows]);
    }

    public function studentCharges(Establishment $establishment, Student $student): JsonResponse
    {
        $this->ensureStudentBelongsToEstablishment($establishment, $student);
        $schoolYearId = $establishment->schoolYears()->where('is_current', true)->value('id');

        if ($schoolYearId === null) {
            return response()->json(['data' => []]);
        }

        $charges = $establishment->studentFeeCharges()
            ->where('school_year_id', $schoolYearId)
            ->where('student_id', $student->getKey())
            ->with('schoolFee')
            ->withSum(['payments as paid_amount' => fn (Builder $query): Builder => $query->where('status', 'valide')], 'amount_applied')
            ->orderBy('id')
            ->get();

        return response()->json([
            'data' => $charges->map(function (StudentFeeCharge $charge): array {
                $due = max(0, round((float) $charge->amount - (float) $charge->discount, 2));
                $paid = (float) ($charge->paid_amount ?? 0);

                return [
                    'id' => (string) $charge->getKey(),
                    'label' => $charge->schoolFee->label,
                    'due' => number_format($due, 2, '.', ''),
                    'paid' => number_format($paid, 2, '.', ''),
                    'remaining' => number_format(max(0, round($due - $paid, 2)), 2, '.', ''),
                    'currency' => $charge->currency,
                ];
            }),
        ]);
    }

    public function payments(Establishment $establishment): JsonResponse
    {
        $payments = $establishment->studentFeePayments()
            ->with(['student', 'schoolFee', 'recordedBy'])
            ->orderByDesc('paid_at')
            ->orderByDesc('id')
            ->limit(500)
            ->get();

        return response()->json([
            'data' => $payments->map(fn (StudentFeePayment $payment): array => $this->paymentPayload($payment)),
        ]);
    }

    public function collect(Request $request, Establishment $establishment): JsonResponse
    {
        $validated = $request->validate([
            'student_id' => ['required', 'integer'],
            'charge_id' => ['required', 'integer'],
            'amount' => ['required', 'numeric', 'gt:0', 'max:999999999999.99', 'regex:/^\d{1,12}(?:\.\d{1,2})?$/'],
            'currency' => ['required', Rule::in(['USD', 'CDF'])],
            'channel' => ['required', Rule::in(StudentFeePayment::CHANNELS)],
            'reference' => ['nullable', 'required_if:channel,banque,mobile_money', 'string', 'max:120'],
            'idempotency_key' => ['required', 'uuid'],
        ]);
        $fingerprint = $this->fingerprint([
            'student_id' => (string) $validated['student_id'],
            'charge_id' => (string) $validated['charge_id'],
            'amount' => number_format((float) $validated['amount'], 2, '.', ''),
            'currency' => $validated['currency'],
            'channel' => $validated['channel'],
            'reference' => trim((string) ($validated['reference'] ?? '')),
        ]);

        [$payment, $created] = DB::transaction(function () use ($establishment, $fingerprint, $request, $validated): array {
            $charge = $establishment->studentFeeCharges()
                ->whereKey($validated['charge_id'])
                ->where('student_id', $validated['student_id'])
                ->lockForUpdate()
                ->first();

            if (! $charge instanceof StudentFeeCharge) {
                abort(Response::HTTP_NOT_FOUND);
            }

            $existing = $establishment->studentFeePayments()
                ->where('idempotency_key', $validated['idempotency_key'])
                ->lockForUpdate()
                ->first();

            if ($existing instanceof StudentFeePayment) {
                $this->assertMatchingFingerprint($existing->request_fingerprint, $fingerprint);

                return [$existing->load(['student', 'schoolFee', 'recordedBy']), false];
            }

            $amountReceived = (float) $validated['amount'];
            $currencyReceived = $validated['currency'];
            $currencyApplied = $charge->currency;
            $amountApplied = $amountReceived;
            $exchangeRate = null;
            $exchangeRateDate = null;
            $exchangeRateScope = null;
            $paidAt = now('Africa/Kinshasa');

            if ($currencyReceived !== $currencyApplied) {
                $exchangeRateDate = $paidAt->toDateString();
                $dailyRate = $establishment->exchangeRates()
                    ->where('effective_date', $exchangeRateDate)
                    ->lockForUpdate()
                    ->first();

                if ($dailyRate === null) {
                    throw ValidationException::withMessages([
                        'currency' => ['Aucun taux USD/CDF de cet établissement n’est enregistré pour aujourd’hui. Saisissez le taux du jour avant de convertir ce paiement.'],
                    ]);
                }

                $exchangeRate = (float) $dailyRate->cdf_per_usd;
                $amountApplied = $currencyApplied === 'USD'
                    ? round($amountReceived / $exchangeRate, 2, PHP_ROUND_HALF_UP)
                    : round($amountReceived * $exchangeRate, 2, PHP_ROUND_HALF_UP);
                $exchangeRateScope = 'etablissement';
            }

            $paidAmount = (float) $charge->payments()->where('status', 'valide')->sum('amount_applied');
            $remaining = round((float) $charge->amount - (float) $charge->discount - $paidAmount, 2);

            if ($amountApplied <= 0) {
                throw ValidationException::withMessages([
                    'amount' => ['Le montant converti est trop faible pour régler une partie du frais.'],
                ]);
            }

            if ($amountApplied > $remaining) {
                throw ValidationException::withMessages([
                    'amount' => ['Le montant converti dépasse le solde restant de '.number_format(max(0, $remaining), 2, ',', ' ').' '.$currencyApplied.'.'],
                ]);
            }

            $payment = $establishment->studentFeePayments()->create([
                'school_year_id' => $charge->school_year_id,
                'school_fee_id' => $charge->school_fee_id,
                'student_fee_charge_id' => $charge->getKey(),
                'student_id' => $charge->student_id,
                'receipt_no' => 'REC-'.strtoupper((string) Str::ulid()),
                'idempotency_key' => $validated['idempotency_key'],
                'request_fingerprint' => $fingerprint,
                'amount_received' => number_format($amountReceived, 2, '.', ''),
                'currency_received' => $currencyReceived,
                'amount_applied' => number_format($amountApplied, 2, '.', ''),
                'currency_applied' => $currencyApplied,
                'exchange_rate' => $exchangeRate,
                'exchange_rate_date' => $exchangeRateDate,
                'exchange_rate_scope' => $exchangeRateScope,
                'channel' => $validated['channel'],
                'reference' => filled($validated['reference'] ?? null) ? trim($validated['reference']) : null,
                'status' => 'valide',
                'paid_at' => $paidAt,
                'recorded_by_user_id' => $request->user()?->getAuthIdentifier(),
            ]);

            return [$payment->load(['student', 'schoolFee', 'recordedBy']), true];
        }, 3);

        return response()->json(
            ['data' => $this->paymentPayload($payment)],
            $created ? Response::HTTP_CREATED : Response::HTTP_OK,
        );
    }

    public function cancel(Request $request, Establishment $establishment, int $payment): Response
    {
        $validated = $request->validate([
            'reason' => ['required', 'string', 'min:5', 'max:1000'],
        ]);

        DB::transaction(function () use ($establishment, $payment, $request, $validated): void {
            $record = $establishment->studentFeePayments()
                ->whereKey($payment)
                ->lockForUpdate()
                ->firstOrFail();

            if ($record->status !== 'valide') {
                throw ValidationException::withMessages([
                    'payment' => ['Ce paiement est déjà annulé.'],
                ]);
            }

            $record->update([
                'status' => 'annule',
                'cancel_reason' => trim($validated['reason']),
                'cancelled_at' => now(),
                'cancelled_by_user_id' => $request->user()?->getAuthIdentifier(),
            ]);
        }, 3);

        return response()->noContent();
    }

    private function feeWithTotals(SchoolFee $fee): SchoolFee
    {
        return SchoolFee::query()
            ->whereKey($fee->getKey())
            ->withSum('charges as expected_amount', 'amount')
            ->withSum('charges as discount_amount', 'discount')
            ->withSum(['payments as collected_amount' => fn (Builder $query): Builder => $query->where('status', 'valide')], 'amount_applied')
            ->firstOrFail();
    }

    /** @return array<string, mixed> */
    private function feePayload(SchoolFee $fee): array
    {
        $expected = max(0, (float) ($fee->expected_amount ?? 0) - (float) ($fee->discount_amount ?? 0));

        return [
            'id' => (string) $fee->getKey(),
            'establishment_id' => (string) $fee->establishment_id,
            'school_year_id' => (string) $fee->school_year_id,
            'category_label' => $fee->category_label,
            'label' => $fee->label,
            'amount' => $fee->amount,
            'currency' => $fee->currency,
            'class_ids' => 'all',
            'class_labels' => 'Toutes les classes',
            'period_label' => $fee->period_label,
            'year_id' => (string) $fee->school_year_id,
            'expected' => number_format($expected, 2, '.', ''),
            'collected' => number_format((float) ($fee->collected_amount ?? 0), 2, '.', ''),
        ];
    }

    /** @return array<string, mixed> */
    private function paymentPayload(StudentFeePayment $payment): array
    {
        $student = $payment->student;

        return [
            'id' => (string) $payment->getKey(),
            'establishment_id' => (string) $payment->establishment_id,
            'school_id' => (string) $payment->establishment_id,
            'student_id' => (string) $payment->student_id,
            'charge_id' => (string) $payment->student_fee_charge_id,
            'amount' => $payment->amount_received,
            'currency' => $payment->currency_received,
            'amount_received' => $payment->amount_received,
            'currency_received' => $payment->currency_received,
            'amount_applied' => $payment->amount_applied,
            'currency_applied' => $payment->currency_applied,
            'exchange_rate' => $payment->exchange_rate,
            'exchange_rate_date' => $payment->exchange_rate_date?->toDateString(),
            'exchange_rate_scope' => $payment->exchange_rate_scope,
            'channel' => $payment->channel,
            'cashbox_id' => null,
            'cashbox_name' => 'À rapprocher en caisse',
            'reference' => $payment->reference,
            'receipt_no' => $payment->receipt_no,
            'date' => $payment->paid_at?->toISOString(),
            'recorded_by' => $payment->recordedBy?->name ?? '',
            'fee_label' => $payment->schoolFee?->label ?? '',
            'student_name' => $student === null ? '' : trim($student->last_name.' '.($student->post_name ?? '').' '.$student->first_name),
            'status' => $payment->status,
            'cancel_reason' => $payment->cancel_reason,
        ];
    }

    /** @param array<string, string> $values */
    private function fingerprint(array $values): string
    {
        return hash('sha256', json_encode($values, JSON_THROW_ON_ERROR));
    }

    private function assertMatchingFingerprint(string $storedFingerprint, string $requestFingerprint): void
    {
        if (! hash_equals($storedFingerprint, $requestFingerprint)) {
            throw ValidationException::withMessages([
                'idempotency_key' => ['Cette clé a déjà été utilisée avec des données différentes. Recommencez avec une nouvelle clé.'],
            ]);
        }
    }

    private function ensureStudentBelongsToEstablishment(Establishment $establishment, Student $student): void
    {
        abort_unless((string) $student->establishment_id === (string) $establishment->getKey(), Response::HTTP_NOT_FOUND);
    }
}
