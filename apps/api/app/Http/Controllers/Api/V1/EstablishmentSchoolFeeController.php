<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\ApplySchoolFeesToEnrollmentAction;
use App\Http\Controllers\Controller;
use App\Models\AcademicPeriod;
use App\Models\AcademicStructureNode;
use App\Models\Classroom;
use App\Models\Establishment;
use App\Models\FeeCategory;
use App\Models\FeeInstallment;
use App\Models\SchoolFee;
use App\Models\SchoolFeeTarget;
use App\Models\SchoolYear;
use App\Models\Student;
use App\Models\StudentFeeCharge;
use App\Models\StudentFeeChargeAdjustment;
use App\Models\StudentFeePayment;
use App\Models\StudentFeePaymentAllocation;
use App\Services\EstablishmentCodeGenerator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

class EstablishmentSchoolFeeController extends Controller
{
    private const STANDARD_CATEGORIES = [
        ['code' => 'inscription', 'name' => 'Inscription', 'display_order' => 10],
        ['code' => 'minerval', 'name' => 'Minerval', 'display_order' => 20],
        ['code' => 'laboratoire_pratique', 'name' => 'Frais de laboratoire / pratique', 'display_order' => 30],
        ['code' => 'stage', 'name' => 'Frais de stage', 'display_order' => 40],
        ['code' => 'frais_etat', 'name' => 'Frais d’État (EXETAT / TENASOSP / TENAFEP)', 'display_order' => 50],
        ['code' => 'bulletin_fiche', 'name' => 'Bulletin / fiche', 'display_order' => 60],
        ['code' => 'transport', 'name' => 'Transport', 'display_order' => 70],
        ['code' => 'autre', 'name' => 'Autre', 'display_order' => 80],
    ];

    private const PERIOD_LABELS = [
        'T1' => '1er trimestre',
        'T2' => '2e trimestre',
        'T3' => '3e trimestre',
        'S1' => '1er semestre',
        'S2' => '2e semestre',
    ];

    public function categories(Establishment $establishment): JsonResponse
    {
        $schoolYear = $establishment->schoolYears()->where('is_current', true)->first();
        if (! $schoolYear instanceof SchoolYear) {
            return response()->json(['data' => []]);
        }

        DB::transaction(function () use ($establishment, $schoolYear): void {
            $lockedSchoolYear = SchoolYear::query()->whereKey($schoolYear->getKey())->lockForUpdate()->firstOrFail();
            foreach (self::STANDARD_CATEGORIES as $definition) {
                $lockedSchoolYear->feeCategories()->firstOrCreate(
                    [
                        'establishment_id' => $establishment->getKey(),
                        'code' => $definition['code'],
                    ],
                    [
                        'name' => $definition['name'],
                        'reference_currency' => 'USD',
                        'is_required' => false,
                        'display_order' => $definition['display_order'],
                        'is_active' => true,
                    ],
                );
            }
        }, 3);

        return response()->json([
            'data' => $schoolYear->feeCategories()
                ->where('is_active', true)
                ->orderBy('display_order')
                ->orderBy('name')
                ->get()
                ->map(fn (FeeCategory $category): array => $this->categoryPayload($category)),
        ]);
    }

    public function storeCategory(Request $request, Establishment $establishment): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'min:2', 'max:120'],
            'code' => ['nullable', 'string', 'min:2', 'max:64', 'regex:/^[a-z0-9_]+$/'],
            'reference_currency' => ['required', Rule::in(['USD', 'CDF'])],
            'is_required' => ['sometimes', 'boolean'],
            'display_order' => ['sometimes', 'integer', 'min:0', 'max:9999'],
        ]);
        $name = trim($validated['name']);
        $code = $validated['code'] ?? Str::slug($name, '_');
        if ($code === '') {
            throw ValidationException::withMessages(['code' => ['Saisissez un code de catégorie valide.']]);
        }

        $category = DB::transaction(function () use ($code, $establishment, $name, $validated): FeeCategory {
            $schoolYear = $establishment->schoolYears()
                ->where('is_current', true)
                ->lockForUpdate()
                ->first();
            if (! $schoolYear instanceof SchoolYear) {
                throw ValidationException::withMessages(['school_year' => ['Définissez une année scolaire active avant de créer une catégorie.']]);
            }

            if ($schoolYear->feeCategories()->where('code', $code)->exists()) {
                throw ValidationException::withMessages(['code' => ['Ce code de catégorie existe déjà pour cette année scolaire.']]);
            }

            return $schoolYear->feeCategories()->create([
                'establishment_id' => $establishment->getKey(),
                'name' => $name,
                'code' => $code,
                'reference_currency' => $validated['reference_currency'],
                'is_required' => (bool) ($validated['is_required'] ?? false),
                'display_order' => (int) ($validated['display_order'] ?? 0),
                'is_active' => true,
            ]);
        }, 3);

        return response()->json(['data' => $this->categoryPayload($category)], Response::HTTP_CREATED);
    }

    public function index(Establishment $establishment): JsonResponse
    {
        $fees = $establishment->schoolFees()
            ->select('school_fees.*')
            ->with(['category', 'installments', 'targets.classroom.academicStructureNode.parent.parent.parent.parent.parent'])
            ->withSum(['charges as expected_amount' => fn (Builder $query): Builder => $query->whereNull('superseded_at')], 'amount')
            ->withSum(['charges as discount_amount' => fn (Builder $query): Builder => $query->whereNull('superseded_at')], 'discount')
            ->addSelect([
                'adjustment_amount' => StudentFeeChargeAdjustment::query()
                    ->selectRaw('COALESCE(SUM(student_fee_charge_adjustments.amount), 0)')
                    ->join('student_fee_charges', 'student_fee_charge_adjustments.student_fee_charge_id', '=', 'student_fee_charges.id')
                    ->whereColumn('student_fee_charges.school_fee_id', 'school_fees.id')
                    ->whereNull('student_fee_charges.superseded_at'),
            ])
            ->orderByDesc('school_year_id')
            ->orderBy('id')
            ->get();

        $fees->each(fn (SchoolFee $fee) => $fee->setAttribute('collected_amount', $this->collectedAmountForFee($fee)));

        return response()->json([
            'data' => $fees->map(fn (SchoolFee $fee): array => $this->feePayload($fee)),
        ]);
    }

    public function store(Request $request, Establishment $establishment, ApplySchoolFeesToEnrollmentAction $applySchoolFees): JsonResponse
    {
        $validated = $request->validate([
            'category_id' => ['nullable', 'integer', 'required_without:category_label'],
            'category_label' => ['nullable', 'required_without:category_id', 'string', 'max:120'],
            'label' => ['required', 'string', 'max:160'],
            'amount' => ['required', 'numeric', 'gt:0', 'max:999999999999.99', 'regex:/^\d{1,12}(?:\.\d{1,2})?$/'],
            'currency' => ['required', Rule::in(['USD', 'CDF'])],
            'frequency' => ['sometimes', Rule::in(['annuel', 'trimestriel', 'semestriel', 'tranche'])],
            'period_key' => ['nullable', 'required_if:frequency,tranche', Rule::in(array_keys(self::PERIOD_LABELS))],
            'period_label' => ['nullable', 'string', 'max:100'],
            'targets' => ['sometimes', 'array', 'min:1'],
            'targets.*.type' => ['required_with:targets', Rule::in(['all', 'cycle', 'option', 'filiere', 'class'])],
            'targets.*.id' => ['nullable', 'integer'],
            'academic_period_id' => ['nullable', 'integer', 'required_if:frequency,tranche'],
            'academic_period_ids' => ['sometimes', 'array'],
            'academic_period_ids.*' => ['required_with:academic_period_ids', 'integer', 'distinct'],
            'due_dates' => ['sometimes', 'array'],
            'due_dates.*' => ['nullable', 'date'],
            'idempotency_key' => ['required', 'uuid'],
        ]);

        $frequency = $validated['frequency'] ?? 'annuel';
        $targetInputs = $validated['targets'] ?? [['type' => 'all', 'id' => null]];
        usort($targetInputs, fn (array $left, array $right): int => [$left['type'], (int) ($left['id'] ?? 0)] <=> [$right['type'], (int) ($right['id'] ?? 0)]);
        $isLegacyRequest = ! array_key_exists('category_id', $validated)
            && ! array_key_exists('frequency', $validated)
            && ! array_key_exists('targets', $validated)
            && ! array_key_exists('academic_period_ids', $validated)
            && ! array_key_exists('period_key', $validated);
        $fingerprintValues = $isLegacyRequest ? [
            'category_label' => trim((string) ($validated['category_label'] ?? '')),
            'label' => trim($validated['label']),
            'amount' => number_format((float) $validated['amount'], 2, '.', ''),
            'currency' => $validated['currency'],
            'period_label' => trim((string) ($validated['period_label'] ?? 'Annuel')),
        ] : [
            'category_id' => $validated['category_id'] ?? null,
            'category_label' => isset($validated['category_id']) ? null : trim((string) ($validated['category_label'] ?? '')),
            'label' => trim($validated['label']),
            'amount' => number_format((float) $validated['amount'], 2, '.', ''),
            'currency' => $validated['currency'],
            'frequency' => $frequency,
            'period_key' => $validated['period_key'] ?? null,
            'academic_period_id' => $validated['academic_period_id'] ?? null,
            'academic_period_ids' => array_values($validated['academic_period_ids'] ?? []),
            'due_dates' => array_values($validated['due_dates'] ?? []),
            'targets' => $targetInputs,
        ];
        $fingerprint = $this->fingerprint($fingerprintValues);

        [$fee, $created] = DB::transaction(function () use ($applySchoolFees, $establishment, $fingerprint, $frequency, $isLegacyRequest, $request, $targetInputs, $validated): array {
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

            $category = $this->resolveCategory($establishment, $schoolYear, $validated);
            $targets = $this->normalizeTargets($establishment, $schoolYear, $targetInputs);
            $installmentPeriods = $this->resolveInstallmentPeriods($schoolYear, $frequency, $validated);
            $installmentLabels = $this->installmentLabels($frequency, $validated, $isLegacyRequest);
            $installmentCount = count($installmentLabels);
            $dueDates = array_values($validated['due_dates'] ?? []);

            if ($dueDates !== [] && count($dueDates) !== $installmentCount) {
                throw ValidationException::withMessages([
                    'due_dates' => ['Le nombre de dates d’échéance doit correspondre au nombre de tranches générées.'],
                ]);
            }

            foreach ($dueDates as $dueDate) {
                if ($dueDate === null || $dueDate === '') {
                    continue;
                }

                $date = Carbon::parse((string) $dueDate)->toDateString();
                $startsBeforeYear = $schoolYear->start_date !== null && $date < $schoolYear->start_date->toDateString();
                $endsAfterYear = $schoolYear->end_date !== null && $date > $schoolYear->end_date->toDateString();

                if ($startsBeforeYear || $endsAfterYear) {
                    throw ValidationException::withMessages([
                        'due_dates' => ['Chaque date d’échéance doit être comprise dans les dates de l’année scolaire active ('.$schoolYear->label.').'],
                    ]);
                }
            }

            if ($installmentPeriods !== [] && count($installmentPeriods) !== $installmentCount) {
                throw ValidationException::withMessages([
                    'academic_period_ids' => ['Le nombre de périodes scolaires ne correspond pas au nombre de tranches.'],
                ]);
            }

            $installmentAmounts = $this->splitAmountAcrossInstallments($validated['amount'], $installmentCount);

            $fee = $establishment->schoolFees()->create([
                'school_year_id' => $schoolYear->getKey(),
                'fee_category_id' => $category->getKey(),
                'category_label' => $category->name,
                'label' => trim($validated['label']),
                'amount' => number_format((float) $validated['amount'], 2, '.', ''),
                'currency' => $validated['currency'],
                'frequency' => $frequency,
                'period_key' => $validated['period_key'] ?? null,
                'period_label' => $frequency === 'tranche'
                    ? self::PERIOD_LABELS[$validated['period_key']]
                    : ($frequency === 'annuel' && $isLegacyRequest ? trim((string) ($validated['period_label'] ?? 'Annuel')) : $this->frequencyLabel($frequency)),
                'idempotency_key' => $validated['idempotency_key'],
                'request_fingerprint' => $fingerprint,
                'created_by_user_id' => $request->user()?->getAuthIdentifier(),
            ]);

            foreach ($installmentLabels as $index => $installmentLabel) {
                $period = $installmentPeriods[$index] ?? null;
                $dueDate = $dueDates[$index] ?? $period?->end_date?->toDateString();
                if ($dueDate !== null && $dueDate !== '') {
                    $normalizedDueDate = Carbon::parse((string) $dueDate)->toDateString();
                    $startsBeforeYear = $schoolYear->start_date !== null && $normalizedDueDate < $schoolYear->start_date->toDateString();
                    $endsAfterYear = $schoolYear->end_date !== null && $normalizedDueDate > $schoolYear->end_date->toDateString();

                    if ($startsBeforeYear || $endsAfterYear) {
                        throw ValidationException::withMessages([
                            'due_dates' => ['Chaque date d’échéance doit être comprise dans les dates de l’année scolaire active ('.$schoolYear->label.').'],
                        ]);
                    }
                }

                $fee->installments()->create([
                    'academic_period_id' => $period?->getKey(),
                    'label' => $installmentLabel,
                    'position' => $index + 1,
                    'amount' => $installmentAmounts[$index],
                    'due_date' => $dueDate,
                ]);
            }

            foreach ($targets as $target) {
                $fee->targets()->create($target);
            }

            $enrollments = $schoolYear->studentEnrollments()
                ->where('is_current', true)
                ->whereHas('student', fn (Builder $query): Builder => $query->where('status', 'actif'))
                ->with('student')
                ->get();

            foreach ($enrollments as $enrollment) {
                $applySchoolFees->handle($schoolYear, $enrollment);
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
            ->whereNull('superseded_at')
            ->whereHas('student', fn (Builder $query): Builder => $query->where('status', 'actif'))
            ->with(['student.enrollments' => function (Relation $query) use ($schoolYear): void {
                $query->where('school_year_id', $schoolYear->getKey())
                    ->where('is_current', true)
                    ->with('classroom.academicStructureNode.parent.parent.parent.parent.parent');
            }])
            ->withSum(['paymentAllocations as paid_amount' => fn (Builder $query): Builder => $query->whereHas('payment', fn (Builder $paymentQuery): Builder => $paymentQuery->where('status', 'valide'))], 'amount_applied')
            ->withSum('adjustments as adjustment_amount', 'amount')
            ->orderBy('student_id')
            ->get();

        $chargesByStudent = $charges->groupBy('student_id');
        $enrollments = $schoolYear->studentEnrollments()
            ->where('is_current', true)
            ->whereHas('student', fn (Builder $query): Builder => $query->where('status', 'actif'))
            ->with(['student', 'classroom.academicStructureNode.parent.parent.parent.parent.parent'])
            ->orderBy('student_id')
            ->get()
            ->unique('student_id');

        $rows = $enrollments->map(function ($enrollment) use ($chargesByStudent): array {
            /** @var Student $student */
            $student = $enrollment->student;
            $studentCharges = $chargesByStudent->get((string) $student->getKey(), collect());
            $amounts = [];

            foreach (['USD', 'CDF'] as $currency) {
                $currencyCharges = $studentCharges->where('currency', $currency);
                if ($currencyCharges->isEmpty()) {
                    continue;
                }

                $due = $currencyCharges->sum(fn (StudentFeeCharge $charge): float => max(0, (float) $charge->amount - (float) $charge->discount - (float) ($charge->adjustment_amount ?? 0)));
                $discount = $currencyCharges->sum(fn (StudentFeeCharge $charge): float => (float) $charge->discount + (float) ($charge->adjustment_amount ?? 0));
                $paid = $currencyCharges->sum(fn (StudentFeeCharge $charge): float => (float) ($charge->paid_amount ?? 0));
                $balance = max(0, round($due - $paid, 2));
                $amounts[$currency] = [
                    'due' => number_format($due, 2, '.', ''),
                    'discount' => number_format($discount, 2, '.', ''),
                    'paid' => number_format($paid, 2, '.', ''),
                    'balance' => number_format($balance, 2, '.', ''),
                ];
            }

            $hasBalance = collect($amounts)->contains(fn (array $item): bool => (float) $item['balance'] > 0);
            $hasPaid = collect($amounts)->contains(fn (array $item): bool => (float) $item['paid'] > 0);

            return [
                'student_id' => (string) $student->getKey(),
                'name' => trim($student->last_name.' '.($student->post_name ?? '').' '.$student->first_name),
                'matricule' => $student->matricule,
                'class_name' => $enrollment->classroom?->full_name ?? '',
                'parent_est_personnel' => (bool) $enrollment->parent_is_staff,
                'amounts' => $amounts,
                'state' => $hasBalance ? ($hasPaid ? 'partiel' : 'impaye') : 'solde',
            ];
        })->values();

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
            ->whereNull('superseded_at')
            ->with(['schoolFee', 'installment', 'adjustments.author', 'adjustments.reversal'])
            ->withSum(['paymentAllocations as paid_amount' => fn (Builder $query): Builder => $query->whereHas('payment', fn (Builder $paymentQuery): Builder => $paymentQuery->where('status', 'valide'))], 'amount_applied')
            ->orderBy('id')
            ->get();

        return response()->json([
            'data' => $charges->map(function (StudentFeeCharge $charge): array {
                $adjustmentAmount = $charge->adjustments->sum(fn (StudentFeeChargeAdjustment $adjustment): float => (float) $adjustment->amount);
                $discountAmount = round((float) $charge->discount + $adjustmentAmount, 2);
                $due = max(0, round((float) $charge->amount - $discountAmount, 2));
                $paid = (float) ($charge->paid_amount ?? 0);

                return [
                    'id' => (string) $charge->getKey(),
                    'label' => $charge->schoolFee->label,
                    'installment_id' => $charge->fee_installment_id === null ? null : (string) $charge->fee_installment_id,
                    'installment_label' => $charge->installment?->label ?? $charge->schoolFee->period_label,
                    'due_date' => $charge->installment?->due_date?->toDateString(),
                    'discount_amount' => number_format($discountAmount, 2, '.', ''),
                    'due' => number_format($due, 2, '.', ''),
                    'paid' => number_format($paid, 2, '.', ''),
                    'remaining' => number_format(max(0, round($due - $paid, 2)), 2, '.', ''),
                    'currency' => $charge->currency,
                    'adjustments' => $charge->adjustments->map(fn (StudentFeeChargeAdjustment $adjustment): array => $this->adjustmentPayload($adjustment))->values()->all(),
                ];
            }),
        ]);
    }

    public function storeDiscount(Request $request, Establishment $establishment, StudentFeeCharge $charge): JsonResponse
    {
        $validated = $request->validate([
            'amount' => ['required', 'numeric', 'gt:0', 'max:999999999999.99', 'regex:/^\\d{1,12}(?:\\.\\d{1,2})?$/'],
            'reason' => ['required', 'string', 'min:3', 'max:1000'],
        ]);

        $adjustment = DB::transaction(function () use ($charge, $establishment, $request, $validated): StudentFeeChargeAdjustment {
            $lockedCharge = $establishment->studentFeeCharges()
                ->whereKey($charge->getKey())
                ->whereNull('superseded_at')
                ->lockForUpdate()
                ->firstOrFail();
            $netAdjustments = (float) $lockedCharge->adjustments()->sum('amount');
            $paid = (float) $lockedCharge->paymentAllocations()
                ->whereHas('payment', fn (Builder $query): Builder => $query->where('status', 'valide'))
                ->sum('amount_applied');
            $remaining = max(0, round((float) $lockedCharge->amount - (float) $lockedCharge->discount - $netAdjustments - $paid, 2));
            $amount = round((float) $validated['amount'], 2);

            if ($amount > $remaining) {
                throw ValidationException::withMessages([
                    'amount' => ['La réduction dépasse le solde restant de '.number_format($remaining, 2, ',', ' ').' '.$lockedCharge->currency.'.'],
                ]);
            }

            return $lockedCharge->adjustments()->create([
                'entry_type' => 'reduction',
                'amount' => number_format($amount, 2, '.', ''),
                'reason' => trim($validated['reason']),
                'created_by_user_id' => $request->user()->getAuthIdentifier(),
                'created_at' => now('Africa/Kinshasa'),
            ])->load(['author', 'reversal']);
        }, 3);

        return response()->json(['data' => $this->adjustmentPayload($adjustment)], Response::HTTP_CREATED);
    }

    public function reverseDiscount(Request $request, Establishment $establishment, StudentFeeCharge $charge, StudentFeeChargeAdjustment $adjustment): JsonResponse
    {
        $validated = $request->validate([
            'reason' => ['required', 'string', 'min:3', 'max:1000'],
        ]);

        $reversal = DB::transaction(function () use ($adjustment, $charge, $establishment, $request, $validated): StudentFeeChargeAdjustment {
            $lockedCharge = $establishment->studentFeeCharges()
                ->whereKey($charge->getKey())
                ->whereNull('superseded_at')
                ->lockForUpdate()
                ->firstOrFail();
            $original = $lockedCharge->adjustments()
                ->whereKey($adjustment->getKey())
                ->lockForUpdate()
                ->firstOrFail();

            if ($original->entry_type !== 'reduction' || $original->reversal_of_discount_id !== null) {
                throw ValidationException::withMessages(['adjustment' => ['Seule une réduction initiale peut être annulée.']]);
            }

            if ($original->reversal()->exists()) {
                throw ValidationException::withMessages(['adjustment' => ['Cette réduction a déjà été annulée.']]);
            }

            return $lockedCharge->adjustments()->create([
                'entry_type' => 'annulation',
                'amount' => number_format(-1 * (float) $original->amount, 2, '.', ''),
                'reason' => trim($validated['reason']),
                'created_by_user_id' => $request->user()->getAuthIdentifier(),
                'reversal_of_discount_id' => $original->getKey(),
                'created_at' => now('Africa/Kinshasa'),
            ])->load(['author', 'originalDiscount.author']);
        }, 3);

        return response()->json(['data' => $this->adjustmentPayload($reversal)], Response::HTTP_CREATED);
    }

    public function removeCharge(Request $request, Establishment $establishment, StudentFeeCharge $charge): JsonResponse
    {
        $validated = $request->validate([
            'reason' => ['required', 'string', 'min:3', 'max:1000'],
        ]);

        $adjustment = DB::transaction(function () use ($charge, $establishment, $request, $validated): StudentFeeChargeAdjustment {
            $lockedCharge = $establishment->studentFeeCharges()
                ->whereKey($charge->getKey())
                ->whereNull('superseded_at')
                ->lockForUpdate()
                ->firstOrFail();
            $paid = (float) $lockedCharge->paymentAllocations()
                ->whereHas('payment', fn (Builder $query): Builder => $query->where('status', 'valide'))
                ->sum('amount_applied');

            if ($paid > 0) {
                throw ValidationException::withMessages([
                    'charge' => ['Un frais déjà payé ne peut pas être retiré. Annulez le paiement avec la procédure financière prévue.'],
                ]);
            }

            $netAdjustments = (float) $lockedCharge->adjustments()->sum('amount');
            $remaining = max(0, round((float) $lockedCharge->amount - (float) $lockedCharge->discount - $netAdjustments, 2));

            if ($remaining <= 0) {
                throw ValidationException::withMessages([
                    'charge' => ['Ce frais est déjà entièrement réduit ou exonéré.'],
                ]);
            }

            return $lockedCharge->adjustments()->create([
                'entry_type' => 'exoneration',
                'amount' => number_format($remaining, 2, '.', ''),
                'reason' => trim($validated['reason']),
                'created_by_user_id' => $request->user()->getAuthIdentifier(),
                'created_at' => now('Africa/Kinshasa'),
            ])->load(['author', 'reversal']);
        }, 3);

        return response()->json(['data' => $this->adjustmentPayload($adjustment)], Response::HTTP_CREATED);
    }

    public function payments(Request $request, Establishment $establishment): JsonResponse
    {
        $validated = $request->validate([
            'student_id' => ['nullable', 'integer'],
        ]);

        $query = $establishment->studentFeePayments()
            ->with(['student', 'schoolFee', 'recordedBy', 'cashbox', 'allocations.charge.schoolFee'])
            ->orderByDesc('paid_at')
            ->orderByDesc('id');
        if (isset($validated['student_id'])) {
            $query->where('student_id', $validated['student_id']);
        } else {
            $query->limit(500);
        }
        $payments = $query->get();

        return response()->json([
            'data' => $payments->map(fn (StudentFeePayment $payment): array => $this->paymentPayload($payment)),
        ]);
    }

    public function receipt(Establishment $establishment, int $payment): Response
    {
        $record = $establishment->studentFeePayments()
            ->with(['establishment', 'student.enrollments.classroom.academicStructureNode.parent.parent.parent.parent.parent', 'schoolFee', 'cashbox', 'allocations.charge.schoolFee'])
            ->whereKey($payment)
            ->firstOrFail();

        return response()->view('school-payment-receipt', ['payment' => $record]);
    }

    public function collect(Request $request, Establishment $establishment): JsonResponse
    {
        $validated = $request->validate([
            'student_id' => ['required', 'integer'],
            'charge_id' => ['nullable', 'required_without:allocations', 'integer'],
            'amount' => ['required', 'numeric', 'gt:0', 'max:999999999999.99', 'regex:/^\d{1,12}(?:\.\d{1,2})?$/'],
            'currency' => ['required', Rule::in(['USD', 'CDF'])],
            'allocations' => ['sometimes', 'required', 'array', 'min:1'],
            'allocations.*.charge_id' => ['required_with:allocations', 'integer', 'distinct'],
            'allocations.*.amount_applied' => ['required_with:allocations', 'numeric', 'gt:0', 'max:999999999999.99', 'regex:/^\d{1,12}(?:\.\d{1,2})?$/'],
            'channel' => ['required', Rule::in(StudentFeePayment::CHANNELS)],
            'cashbox_id' => ['required', 'integer'],
            'reference' => ['nullable', 'required_if:channel,banque,mobile_money', 'string', 'max:120'],
            'idempotency_key' => ['required', 'uuid'],
        ]);
        $allocationInputs = $validated['allocations'] ?? [[
            'charge_id' => $validated['charge_id'],
            'amount_applied' => null,
        ]];
        usort($allocationInputs, fn (array $left, array $right): int => (int) $left['charge_id'] <=> (int) $right['charge_id']);
        $fingerprint = $this->fingerprint([
            'student_id' => (string) $validated['student_id'],
            'amount' => number_format((float) $validated['amount'], 2, '.', ''),
            'currency' => $validated['currency'],
            'allocations' => array_map(fn (array $allocation): array => [
                'charge_id' => (string) $allocation['charge_id'],
                'amount_applied' => $allocation['amount_applied'] === null ? null : number_format((float) $allocation['amount_applied'], 2, '.', ''),
            ], $allocationInputs),
            'channel' => $validated['channel'],
            'cashbox_id' => (string) $validated['cashbox_id'],
            'reference' => trim((string) ($validated['reference'] ?? '')),
        ]);

        [$payment, $created] = DB::transaction(function () use ($allocationInputs, $establishment, $fingerprint, $request, $validated): array {
            $chargeIds = array_map(fn (array $allocation): int => (int) $allocation['charge_id'], $allocationInputs);
            $charges = $establishment->studentFeeCharges()
                ->whereIn('id', $chargeIds)
                ->where('student_id', $validated['student_id'])
                ->whereNull('superseded_at')
                ->with(['schoolFee', 'student', 'enrollment.classroom.academicStructureNode.parent.parent.parent.parent.parent'])
                ->withSum('adjustments as adjustment_amount', 'amount')
                ->orderBy('id')
                ->lockForUpdate()
                ->get()
                ->keyBy(fn (StudentFeeCharge $charge): string => (string) $charge->getKey());

            if ($charges->count() !== count($chargeIds)) {
                abort(Response::HTTP_NOT_FOUND);
            }

            $charge = $charges->first();
            if (! $charge instanceof StudentFeeCharge) {
                abort(Response::HTTP_NOT_FOUND);
            }

            $existing = $establishment->studentFeePayments()
                ->where('idempotency_key', $validated['idempotency_key'])
                ->lockForUpdate()
                ->first();

            if ($existing instanceof StudentFeePayment) {
                $this->assertMatchingFingerprint($existing->request_fingerprint, $fingerprint);

                return [$existing->load(['student', 'schoolFee', 'recordedBy', 'cashbox', 'allocations.charge.schoolFee']), false];
            }

            if ($charges->pluck('school_year_id')->unique()->count() !== 1) {
                throw ValidationException::withMessages([
                    'allocations' => ['Un reçu ne peut pas couvrir des frais de plusieurs années scolaires.'],
                ]);
            }

            $schoolYear = $establishment->schoolYears()
                ->whereKey($charge->school_year_id)
                ->lockForUpdate()
                ->firstOrFail();

            $cashbox = $establishment->cashboxes()
                ->whereKey($validated['cashbox_id'])
                ->lockForUpdate()
                ->first();

            if ($cashbox === null) {
                abort(Response::HTTP_NOT_FOUND);
            }

            if ($cashbox->status !== 'ouverte') {
                throw ValidationException::withMessages([
                    'cashbox_id' => ['La caisse choisie est fermée. Ouvrez-la avant d’enregistrer le paiement.'],
                ]);
            }

            if ($cashbox->channel !== $validated['channel'] || $cashbox->currency !== $validated['currency']) {
                throw ValidationException::withMessages([
                    'cashbox_id' => ['La caisse doit correspondre au canal et à la devise réellement reçue.'],
                ]);
            }

            $amountReceived = (float) $validated['amount'];
            $currencyReceived = $validated['currency'];
            $exchangeRate = null;
            $exchangeRateDate = null;
            $exchangeRateScope = null;
            $paidAt = now('Africa/Kinshasa');

            $requiresConversion = $charges->contains(fn (StudentFeeCharge $allocatedCharge): bool => $allocatedCharge->currency !== $currencyReceived);
            if ($requiresConversion) {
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
                $exchangeRateScope = 'etablissement';
            }

            $allocations = [];
            $convertedTotal = 0.0;
            foreach ($allocationInputs as $allocationInput) {
                /** @var StudentFeeCharge $allocatedCharge */
                $allocatedCharge = $charges->get((string) $allocationInput['charge_id']);
                $amountApplied = $allocationInput['amount_applied'] === null
                    ? $this->convertAmount($amountReceived, $currencyReceived, $allocatedCharge->currency, (float) $exchangeRate)
                    : round((float) $allocationInput['amount_applied'], 2, PHP_ROUND_HALF_UP);
                $paidAmount = (float) $allocatedCharge->paymentAllocations()
                    ->whereHas('payment', fn (Builder $query): Builder => $query->where('status', 'valide'))
                    ->sum('amount_applied');
                $remaining = round((float) $allocatedCharge->amount - (float) $allocatedCharge->discount - (float) ($allocatedCharge->adjustment_amount ?? 0) - $paidAmount, 2);

                if ($amountApplied <= 0) {
                    throw ValidationException::withMessages([
                        'allocations' => ['Le montant converti est trop faible pour régler une partie du frais.'],
                    ]);
                }

                if ($amountApplied > $remaining) {
                    throw ValidationException::withMessages([
                        (isset($validated['allocations']) ? 'allocations' : 'amount') => ['Le montant dépasse le solde restant de '.number_format(max(0, $remaining), 2, ',', ' ').' '.$allocatedCharge->currency.'.'],
                    ]);
                }

                $convertedTotal += $allocatedCharge->currency === $currencyReceived
                    ? $amountApplied
                    : $this->convertAmount($amountApplied, $allocatedCharge->currency, $currencyReceived, (float) $exchangeRate);
                $allocations[] = [
                    'charge' => $allocatedCharge,
                    'amount_applied' => number_format($amountApplied, 2, '.', ''),
                    'currency_applied' => $allocatedCharge->currency,
                ];
            }

            if (isset($validated['allocations']) && number_format($convertedTotal, 2, '.', '') !== number_format($amountReceived, 2, '.', '')) {
                throw ValidationException::withMessages([
                    'amount' => ['Le total imputé converti ne correspond pas au montant réellement encaissé.'],
                ]);
            }

            $receiptSequence = $this->nextReceiptSequence($establishment);
            $receiptPrefix = strtoupper(trim((string) $establishment->matricule_prefix));
            if ($receiptPrefix === '') {
                $receiptPrefix = EstablishmentCodeGenerator::matriculePrefix($establishment->name);
            }
            $receiptNo = sprintf('%s-R%05d', $receiptPrefix, $receiptSequence);
            $firstAllocation = $allocations[0];
            $student = $charge->student;
            $classNameSnapshot = $charge->enrollment?->classroom?->full_name;

            $payment = $establishment->studentFeePayments()->create([
                'school_year_id' => $charge->school_year_id,
                'school_fee_id' => $firstAllocation['charge']->school_fee_id,
                'student_fee_charge_id' => $charge->getKey(),
                'student_id' => $charge->student_id,
                'student_name_snapshot' => $student === null ? '' : trim($student->last_name.' '.($student->post_name ?? '').' '.$student->first_name),
                'student_matricule_snapshot' => $student?->matricule ?? '',
                'class_name_snapshot' => $classNameSnapshot,
                'cashbox_id' => $cashbox->getKey(),
                'receipt_no' => $receiptNo,
                'receipt_sequence' => $receiptSequence,
                'idempotency_key' => $validated['idempotency_key'],
                'request_fingerprint' => $fingerprint,
                'amount_received' => number_format($amountReceived, 2, '.', ''),
                'currency_received' => $currencyReceived,
                'amount_applied' => $firstAllocation['amount_applied'],
                'currency_applied' => $firstAllocation['currency_applied'],
                'exchange_rate' => $exchangeRate,
                'exchange_rate_date' => $exchangeRateDate,
                'exchange_rate_scope' => $exchangeRateScope,
                'channel' => $validated['channel'],
                'reference' => filled($validated['reference'] ?? null) ? trim($validated['reference']) : null,
                'status' => 'valide',
                'paid_at' => $paidAt,
                'recorded_by_user_id' => $request->user()?->getAuthIdentifier(),
            ]);

            foreach ($allocations as $allocation) {
                $payment->allocations()->create([
                    'student_fee_charge_id' => $allocation['charge']->getKey(),
                    'amount_applied' => $allocation['amount_applied'],
                    'currency_applied' => $allocation['currency_applied'],
                ]);
            }

            $cashbox->movements()->create([
                'establishment_id' => $establishment->getKey(),
                'direction' => 'entree',
                'amount' => number_format($amountReceived, 2, '.', ''),
                'label' => 'Paiement scolaire — '.$payment->receipt_no,
                'source' => 'paiement_eleve',
                'source_ref' => $payment->getKey(),
                'student_fee_payment_id' => $payment->getKey(),
                'recorded_by_user_id' => $request->user()?->getAuthIdentifier(),
                'status' => 'valide',
                'occurred_at' => $paidAt,
            ]);

            return [$payment->load(['student', 'schoolFee', 'recordedBy', 'cashbox', 'allocations.charge.schoolFee']), true];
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

            $establishment->cashMovements()
                ->where('student_fee_payment_id', $record->getKey())
                ->where('status', 'valide')
                ->update(['status' => 'annule']);
        }, 3);

        return response()->noContent();
    }

    /** @param array<string, mixed> $validated */
    private function resolveCategory(Establishment $establishment, SchoolYear $schoolYear, array $validated): FeeCategory
    {
        if (isset($validated['category_id'])) {
            $category = $schoolYear->feeCategories()
                ->where('establishment_id', $establishment->getKey())
                ->whereKey($validated['category_id'])
                ->where('is_active', true)
                ->first();

            if (! $category instanceof FeeCategory) {
                throw ValidationException::withMessages(['category_id' => ['Choisissez une catégorie active de cette année scolaire.']]);
            }

            return $category;
        }

        $name = trim((string) ($validated['category_label'] ?? ''));
        $existing = $schoolYear->feeCategories()
            ->where('establishment_id', $establishment->getKey())
            ->whereRaw('LOWER(name) = ?', [mb_strtolower($name)])
            ->first();
        if ($existing instanceof FeeCategory) {
            return $existing;
        }

        $baseCode = Str::slug($name, '_');
        $baseCode = $baseCode === '' ? 'categorie' : mb_substr($baseCode, 0, 56);
        $code = $baseCode;
        $suffix = 2;
        while ($schoolYear->feeCategories()->where('code', $code)->exists()) {
            $code = mb_substr($baseCode, 0, 58).'_'.$suffix;
            $suffix++;
        }

        return $schoolYear->feeCategories()->create([
            'establishment_id' => $establishment->getKey(),
            'name' => $name,
            'code' => $code,
            'reference_currency' => $validated['currency'],
            'is_required' => false,
            'display_order' => 0,
            'is_active' => true,
        ]);
    }

    /** @param array<int, array{type: string, id?: int|string|null}> $inputs
     * @return array<int, array{target_type: string, target_id: int|string|null}>
     */
    private function normalizeTargets(Establishment $establishment, SchoolYear $schoolYear, array $inputs): array
    {
        $hasAllTarget = collect($inputs)->contains(fn (array $target): bool => $target['type'] === 'all');
        if ($hasAllTarget && count($inputs) > 1) {
            throw ValidationException::withMessages(['targets' => ['« Toute l’école » ne peut pas être combiné à d’autres cibles.']]);
        }

        $targets = [];
        $seen = [];
        foreach ($inputs as $input) {
            $type = $input['type'];
            $targetId = $input['id'] ?? null;
            if ($type === 'all') {
                if ($targetId !== null) {
                    throw ValidationException::withMessages(['targets' => ['La cible « Toute l’école » ne doit pas contenir d’identifiant.']]);
                }
                $targets[] = ['target_type' => 'all', 'target_id' => null];

                continue;
            }

            if ($targetId === null) {
                throw ValidationException::withMessages(['targets' => ['Chaque cycle, option, filière ou classe doit avoir un identifiant.']]);
            }

            $key = $type.':'.$targetId;
            if (isset($seen[$key])) {
                throw ValidationException::withMessages(['targets' => ['La même cible ne peut pas être ajoutée deux fois.']]);
            }
            $seen[$key] = true;

            if ($type === 'class') {
                $targetExists = Classroom::query()
                    ->where('establishment_id', $establishment->getKey())
                    ->where('school_year_id', $schoolYear->getKey())
                    ->whereKey($targetId)
                    ->exists();
            } else {
                $targetExists = AcademicStructureNode::query()
                    ->where('school_year_id', $schoolYear->getKey())
                    ->where('kind', $type)
                    ->whereKey($targetId)
                    ->exists();
            }

            if (! $targetExists) {
                throw ValidationException::withMessages(['targets' => ['Une cible pédagogique n’appartient pas à cette année ou à ce type.']]);
            }

            $targets[] = ['target_type' => $type, 'target_id' => (int) $targetId];
        }

        return $targets;
    }

    /** @param array<string, mixed> $validated
     * @return array<int, AcademicPeriod>
     */
    private function resolveInstallmentPeriods(SchoolYear $schoolYear, string $frequency, array $validated): array
    {
        if ($frequency === 'annuel') {
            return [];
        }

        if ($frequency === 'tranche') {
            $periodId = $validated['academic_period_id'] ?? null;
            $period = AcademicPeriod::query()
                ->where('school_year_id', $schoolYear->getKey())
                ->where('is_active', true)
                ->whereKey($periodId)
                ->first();
            if (! $period instanceof AcademicPeriod) {
                throw ValidationException::withMessages(['academic_period_id' => ['Choisissez une période scolaire active de cette année.']]);
            }

            return [$period];
        }

        $periodIds = array_values($validated['academic_period_ids'] ?? []);
        if ($periodIds === []) {
            return [];
        }

        $expectedCount = $frequency === 'trimestriel' ? 3 : 2;
        if (count($periodIds) !== $expectedCount) {
            throw ValidationException::withMessages([
                'academic_period_ids' => ["Choisissez exactement {$expectedCount} périodes scolaires pour cette fréquence."],
            ]);
        }

        $periodsById = AcademicPeriod::query()
            ->where('school_year_id', $schoolYear->getKey())
            ->where('is_active', true)
            ->whereIn('id', $periodIds)
            ->get()
            ->keyBy(fn (AcademicPeriod $period): string => (string) $period->getKey());
        if ($periodsById->count() !== $expectedCount) {
            throw ValidationException::withMessages([
                'academic_period_ids' => ['Toutes les périodes doivent être actives et appartenir à cette année scolaire.'],
            ]);
        }

        return array_map(fn (int|string $id): AcademicPeriod => $periodsById->get((string) $id), $periodIds);
    }

    /** @param array<string, mixed> $validated
     * @return array<int, string>
     */
    private function installmentLabels(string $frequency, array $validated, bool $isLegacyRequest): array
    {
        if ($frequency === 'annuel') {
            return [$isLegacyRequest ? trim((string) ($validated['period_label'] ?? 'Annuel')) : 'Annuel'];
        }

        if ($frequency === 'trimestriel') {
            return ['T1', 'T2', 'T3'];
        }

        if ($frequency === 'semestriel') {
            return ['S1', 'S2'];
        }

        return [self::PERIOD_LABELS[$validated['period_key']]];
    }

    private function frequencyLabel(string $frequency): string
    {
        return match ($frequency) {
            'trimestriel' => 'Trimestriel (3 tranches)',
            'semestriel' => 'Semestriel (2 tranches)',
            'tranche' => 'Tranche spécifique',
            default => 'Annuel (paiement unique)',
        };
    }

    /** @return array<int, string> */
    private function splitAmountAcrossInstallments(string|int|float $amount, int $count): array
    {
        [$whole, $cents] = array_pad(explode('.', (string) $amount, 2), 2, '00');
        $whole = ltrim($whole, '+0') ?: '0';
        $totalCents = ((int) $whole * 100) + (int) str_pad($cents, 2, '0');

        if ($count < 1 || $totalCents < $count) {
            throw ValidationException::withMessages(['amount' => ['Le montant doit permettre au moins un centime par tranche.']]);
        }

        $baseCents = intdiv($totalCents, $count);
        $remainingCents = $totalCents % $count;

        return array_map(function (int $position) use ($baseCents, $remainingCents): string {
            $installmentCents = $baseCents + ($position < $remainingCents ? 1 : 0);

            return intdiv($installmentCents, 100).'.'.str_pad((string) ($installmentCents % 100), 2, '0', STR_PAD_LEFT);
        }, range(0, $count - 1));
    }

    /** @return array<string, mixed> */
    private function categoryPayload(FeeCategory $category): array
    {
        return [
            'id' => (string) $category->getKey(),
            'establishment_id' => (string) $category->establishment_id,
            'school_year_id' => (string) $category->school_year_id,
            'name' => $category->name,
            'code' => $category->code,
            'reference_currency' => $category->reference_currency,
            'is_required' => $category->is_required,
            'display_order' => $category->display_order,
            'is_active' => $category->is_active,
        ];
    }

    /** @return array<string, mixed> */
    private function adjustmentPayload(StudentFeeChargeAdjustment $adjustment): array
    {
        return [
            'id' => (string) $adjustment->getKey(),
            'charge_id' => (string) $adjustment->student_fee_charge_id,
            'type' => $adjustment->entry_type,
            'kind' => $adjustment->entry_type === 'reduction' ? 'remise' : ($adjustment->entry_type === 'exoneration' ? 'exoneration' : 'annulation'),
            'amount' => $adjustment->amount,
            'reason' => $adjustment->reason,
            'author_id' => (string) $adjustment->created_by_user_id,
            'author_name' => $adjustment->author?->name ?? '',
            'reversal_of_discount_id' => $adjustment->reversal_of_discount_id === null
                ? null
                : (string) $adjustment->reversal_of_discount_id,
            'is_reversed' => $adjustment->relationLoaded('reversal') && $adjustment->reversal !== null,
            'reversal_id' => $adjustment->relationLoaded('reversal') && $adjustment->reversal !== null
                ? (string) $adjustment->reversal->getKey()
                : null,
            'created_at' => $adjustment->created_at?->toIso8601String(),
        ];
    }

    private function targetLabel(SchoolFeeTarget $target): string
    {
        if ($target->target_type === 'all') {
            return 'Toute l’école';
        }

        if ($target->target_type === 'class') {
            return $target->classroom?->full_name ?? 'Classe';
        }

        return AcademicStructureNode::query()->whereKey($target->target_id)->value('label') ?? ucfirst($target->target_type);
    }

    private function feeWithTotals(SchoolFee $fee): SchoolFee
    {
        return SchoolFee::query()
            ->select('school_fees.*')
            ->whereKey($fee->getKey())
            ->with(['category', 'installments', 'targets.classroom.academicStructureNode.parent.parent.parent.parent.parent'])
            ->withSum(['charges as expected_amount' => fn (Builder $query): Builder => $query->whereNull('superseded_at')], 'amount')
            ->withSum(['charges as discount_amount' => fn (Builder $query): Builder => $query->whereNull('superseded_at')], 'discount')
            ->addSelect([
                'adjustment_amount' => StudentFeeChargeAdjustment::query()
                    ->selectRaw('COALESCE(SUM(student_fee_charge_adjustments.amount), 0)')
                    ->join('student_fee_charges', 'student_fee_charge_adjustments.student_fee_charge_id', '=', 'student_fee_charges.id')
                    ->whereColumn('student_fee_charges.school_fee_id', 'school_fees.id')
                    ->whereNull('student_fee_charges.superseded_at'),
            ])
            ->firstOrFail()
            ->setAttribute('collected_amount', $this->collectedAmountForFee($fee));
    }

    /** @return array<string, mixed> */
    private function feePayload(SchoolFee $fee): array
    {
        $discountAmount = (float) ($fee->discount_amount ?? 0) + (float) ($fee->adjustment_amount ?? 0);
        $expected = max(0, (float) ($fee->expected_amount ?? 0) - $discountAmount);

        return [
            'id' => (string) $fee->getKey(),
            'establishment_id' => (string) $fee->establishment_id,
            'school_year_id' => (string) $fee->school_year_id,
            'category_id' => $fee->fee_category_id === null ? null : (string) $fee->fee_category_id,
            'category_label' => $fee->category_label,
            'label' => $fee->label,
            'amount' => $fee->amount,
            'currency' => $fee->currency,
            'frequency' => $fee->frequency ?? 'annuel',
            'period_key' => $fee->period_key,
            'installments' => $fee->installments->map(fn (FeeInstallment $installment): array => [
                'id' => (string) $installment->getKey(),
                'academic_period_id' => $installment->academic_period_id === null ? null : (string) $installment->academic_period_id,
                'label' => $installment->label,
                'position' => $installment->position,
                'amount' => $installment->amount,
                'due_date' => $installment->due_date?->toDateString(),
            ])->values()->all(),
            'targets' => $fee->targets->map(fn (SchoolFeeTarget $target): array => [
                'type' => $target->target_type,
                'id' => $target->target_id === null ? null : (string) $target->target_id,
                'label' => $this->targetLabel($target),
            ])->values()->all(),
            'class_ids' => 'all',
            'class_labels' => 'Toutes les classes',
            'period_label' => $fee->period_label,
            'year_id' => (string) $fee->school_year_id,
            'expected' => number_format($expected, 2, '.', ''),
            'discount_amount' => number_format($discountAmount, 2, '.', ''),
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
            'receipt_sequence' => $payment->receipt_sequence,
            'exchange_rate' => $payment->exchange_rate,
            'exchange_rate_date' => $payment->exchange_rate_date?->toDateString(),
            'exchange_rate_scope' => $payment->exchange_rate_scope,
            'channel' => $payment->channel,
            'cashbox_id' => $payment->cashbox === null ? null : (string) $payment->cashbox->getKey(),
            'cashbox_name' => $payment->cashbox?->name ?? '',
            'reference' => $payment->reference,
            'receipt_no' => $payment->receipt_no,
            'date' => $payment->paid_at?->toISOString(),
            'recorded_by' => $payment->recordedBy?->name ?? '',
            'fee_label' => $payment->schoolFee?->label ?? '',
            'student_name' => $payment->student_name_snapshot ?? ($student === null ? '' : trim($student->last_name.' '.($student->post_name ?? '').' '.$student->first_name)),
            'student_matricule' => $payment->student_matricule_snapshot ?? $student?->matricule,
            'class_name' => $payment->class_name_snapshot,
            'status' => $payment->status,
            'cancel_reason' => $payment->cancel_reason,
            'allocations' => $payment->allocations->map(fn (StudentFeePaymentAllocation $allocation): array => [
                'charge_id' => (string) $allocation->student_fee_charge_id,
                'fee_label' => $allocation->charge?->schoolFee?->label ?? '',
                'amount_applied' => $allocation->amount_applied,
                'currency_applied' => $allocation->currency_applied,
            ])->values()->all(),
        ];
    }

    private function collectedAmountForFee(SchoolFee $fee): string
    {
        $amount = StudentFeePaymentAllocation::query()
            ->where('currency_applied', $fee->currency)
            ->whereHas('charge', fn (Builder $query): Builder => $query->where('school_fee_id', $fee->getKey())->whereNull('superseded_at'))
            ->whereHas('payment', fn (Builder $query): Builder => $query->where('status', 'valide'))
            ->sum('amount_applied');

        return number_format((float) $amount, 2, '.', '');
    }

    private function nextReceiptSequence(Establishment $establishment): int
    {
        $timestamp = now('Africa/Kinshasa');
        $existingMaximum = (int) $establishment->studentFeePayments()->max('receipt_sequence');
        DB::table('establishment_receipt_counters')->insertOrIgnore([
            'establishment_id' => $establishment->getKey(),
            'last_sequence' => $existingMaximum,
            'created_at' => $timestamp,
            'updated_at' => $timestamp,
        ]);

        $counter = DB::table('establishment_receipt_counters')
            ->where('establishment_id', $establishment->getKey())
            ->lockForUpdate()
            ->first();

        if ($counter === null) {
            throw new \RuntimeException('Le compteur de reçus de l’année scolaire est indisponible.');
        }

        $nextSequence = max((int) $counter->last_sequence, $existingMaximum) + 1;
        DB::table('establishment_receipt_counters')
            ->where('id', $counter->id)
            ->update(['last_sequence' => $nextSequence, 'updated_at' => $timestamp]);

        return $nextSequence;
    }

    private function convertAmount(float $amount, string $fromCurrency, string $toCurrency, float $cdfPerUsd): float
    {
        if ($fromCurrency === $toCurrency) {
            return round($amount, 2, PHP_ROUND_HALF_UP);
        }

        if ($cdfPerUsd <= 0) {
            throw ValidationException::withMessages([
                'currency' => ['Le taux de change de l’établissement doit être supérieur à zéro.'],
            ]);
        }

        $converted = $fromCurrency === 'USD'
            ? $amount * $cdfPerUsd
            : $amount / $cdfPerUsd;

        return round($converted, 2, PHP_ROUND_HALF_UP);
    }

    /** @param array<string, mixed> $values */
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
