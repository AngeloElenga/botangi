<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AcademicEvaluation;
use App\Models\Guardian;
use App\Models\SchoolAnnouncement;
use App\Models\Student;
use App\Models\StudentAttendance;
use App\Models\StudentEnrollment;
use App\Models\StudentFeeCharge;
use App\Models\StudentFeePayment;
use App\Services\FinancialDerogationService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class GuardianPortalController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $guardian = $this->guardianFor($request);
        if ($guardian === null) {
            return response()->json(['data' => []]);
        }

        $students = $guardian->students()
            ->where('students.status', 'actif')
            ->with('establishment.organization')
            ->orderBy('last_name')
            ->orderBy('first_name')
            ->get();

        return response()->json([
            'data' => $students->map(fn (Student $student): array => $this->summary($student))->values(),
        ]);
    }

    public function show(Request $request, Student $student, FinancialDerogationService $derogations): JsonResponse
    {
        $guardian = $this->guardianFor($request);
        if ($guardian === null) {
            abort(404);
        }

        $linkedStudent = $guardian->students()
            ->where('students.id', $student->getKey())
            ->with('establishment.organization')
            ->firstOrFail();

        return response()->json(['data' => $this->detail($linkedStudent, $guardian, $derogations)]);
    }

    public function announcements(Request $request): JsonResponse
    {
        $guardian = $this->guardianFor($request);
        $announcements = $guardian === null ? collect() : $this->visibleAnnouncements($guardian);

        return response()->json([
            'data' => $announcements->map(fn (SchoolAnnouncement $announcement): array => $this->announcementPayload($announcement))->values(),
            'unread_count' => $announcements->where('is_read', false)->count(),
        ]);
    }

    public function markAnnouncementRead(Request $request, SchoolAnnouncement $announcement): JsonResponse
    {
        $guardian = $this->guardianFor($request);
        if ($guardian === null) {
            abort(404);
        }

        $visible = $this->visibleAnnouncements($guardian)->firstWhere('id', $announcement->getKey());
        if (! $visible instanceof SchoolAnnouncement) {
            abort(404);
        }

        $now = now();
        DB::table('communique_reads')->insertOrIgnore([
            'communique_id' => $announcement->getKey(),
            'user_id' => $request->user()->getAuthIdentifier(),
            'read_at' => $now,
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        return response()->json([
            'data' => ['id' => (string) $announcement->getKey(), 'is_read' => true],
            'unread_count' => $this->visibleAnnouncements($guardian)->where('is_read', false)->count(),
        ]);
    }

    private function guardianFor(Request $request): ?Guardian
    {
        return Guardian::query()
            ->where('user_id', $request->user()->getAuthIdentifier())
            ->first();
    }

    /** @return array<string, mixed> */
    private function summary(Student $student): array
    {
        $establishment = $student->establishment;
        $schoolYear = $establishment->schoolYears()->where('is_current', true)->first();
        $enrollment = $schoolYear?->studentEnrollments()
            ->where('student_id', $student->getKey())
            ->where('is_current', true)
            ->with('classroom.academicStructureNode.parent.parent.parent.parent.parent')
            ->first();
        $attendance = $schoolYear === null
            ? collect()
            : $student->attendances()
                ->where('school_year_id', $schoolYear->getKey())
                ->where('session_id', 'journee')
                ->get();
        $amounts = $this->amounts($student, $schoolYear?->getKey());

        return [
            'student_id' => (string) $student->getKey(),
            'name' => trim(implode(' ', array_filter([$student->last_name, $student->post_name, $student->first_name]))),
            'matricule' => $student->matricule,
            'class_name' => $enrollment?->classroom?->full_name ?? '',
            'school_id' => (string) $establishment->getKey(),
            'school_name' => $establishment->name,
            'school_logo_url' => $establishment->logo_url,
            'organization_name' => $establishment->organization?->name ?? '',
            'attendance_rate' => $attendance->isEmpty()
                ? null
                : round(($attendance->whereIn('status', ['present', 'retard'])->count() / $attendance->count()) * 100, 1),
            'absences' => $attendance->where('status', 'absent')->count(),
            'lates' => $attendance->where('status', 'retard')->count(),
            'amounts' => $amounts,
            'today_exchange_rate' => $student->establishment->exchangeRates()
                ->where('effective_date', now('Africa/Kinshasa')->toDateString())
                ->value('cdf_per_usd'),
            // Official bulletin formulas are establishment-specific and are not inferred here.
            'latest_average' => null,
        ];
    }

    /** @return array<string, mixed> */
    private function detail(Student $student, Guardian $guardian, FinancialDerogationService $derogationService): array
    {
        $summary = $this->summary($student);
        $schoolYearId = $student->establishment->schoolYears()->where('is_current', true)->value('id');
        $enrollment = $schoolYearId === null ? null : $student->enrollments()
            ->where('school_year_id', $schoolYearId)
            ->where('is_current', true)
            ->with('classroom.academicStructureNode.parent.parent.parent.parent.parent')
            ->first();
        $activeDerogations = $enrollment === null ? collect() : $derogationService->activeFor($enrollment);

        $attendance = $schoolYearId === null ? collect() : StudentAttendance::query()
            ->where('establishment_id', $student->establishment_id)
            ->where('student_id', $student->getKey())
            ->where('school_year_id', $schoolYearId)
            ->where('session_id', 'journee')
            ->with('recordedBy')
            ->orderByDesc('date')
            ->limit(100)
            ->get();

        $charges = $schoolYearId === null ? collect() : StudentFeeCharge::query()
            ->where('establishment_id', $student->establishment_id)
            ->where('student_id', $student->getKey())
            ->where('school_year_id', $schoolYearId)
            ->whereNull('superseded_at')
            ->with(['schoolFee', 'installment'])
            ->withSum('adjustments as adjustment_amount', 'amount')
            ->withSum(['paymentAllocations as paid_amount' => fn (Builder $query): Builder => $query
                ->whereHas('payment', fn (Builder $paymentQuery): Builder => $paymentQuery->where('status', 'valide'))], 'amount_applied')
            ->orderBy('id')
            ->get();

        $payments = $schoolYearId === null ? collect() : $student->establishment->studentFeePayments()
            ->where('student_id', $student->getKey())
            ->where('school_year_id', $schoolYearId)
            ->with(['recordedBy', 'allocations.charge.schoolFee'])
            ->orderByDesc('paid_at')
            ->orderByDesc('id')
            ->get();

        $evaluations = $schoolYearId === null || $enrollment === null ? collect() : AcademicEvaluation::query()
            ->where('establishment_id', $student->establishment_id)
            ->where('school_year_id', $schoolYearId)
            ->where('classroom_id', $enrollment->classroom_id)
            ->where('status', AcademicEvaluation::STATUS_VALIDATED)
            ->with(['academicCourse', 'academicPeriod', 'grades' => fn ($query) => $query->where('student_id', $student->getKey())])
            ->orderBy('academic_period_id')
            ->orderBy('assessment_date')
            ->orderBy('id')
            ->get()
            ->filter(fn (AcademicEvaluation $evaluation): bool => $evaluation->grades->contains(fn ($grade): bool => $grade->score !== null))
            ->groupBy(fn (AcademicEvaluation $evaluation): string => (string) $evaluation->academic_period_id)
            ->map(function ($periodEvaluations): array {
                $period = $periodEvaluations->first()->academicPeriod;

                return [
                    'period_label' => $period?->label ?? 'Période scolaire',
                    'entries' => $periodEvaluations->map(function (AcademicEvaluation $evaluation): array {
                        $grade = $evaluation->grades->first();

                        return [
                            'course_name' => $evaluation->academicCourse?->label ?? '',
                            'evaluation_label' => $evaluation->label,
                            'type_label' => $evaluation->type_label,
                            'assessment_date' => $evaluation->assessment_date?->format('Y-m-d'),
                            'score' => $grade?->score === null ? null : (float) $grade->score,
                            'max_score' => (float) $evaluation->max_score,
                        ];
                    })->values(),
                ];
            })->values();

        return [
            ...$summary,
            'attendance' => $attendance->map(fn (StudentAttendance $record): array => [
                'id' => (string) $record->getKey(),
                'school_id' => (string) $record->establishment_id,
                'student_id' => (string) $record->student_id,
                'class_id' => (string) $record->classroom_id,
                'date' => (string) $record->date,
                'session_id' => 'journee',
                'status' => $record->status,
                'justification' => $record->justification,
                'reason' => $record->reason,
                'attachment_name' => null,
                'recorded_by' => $record->recordedBy?->name ?? '',
                'recorded_at' => $record->recorded_at?->toISOString(),
            ])->values(),
            'charges' => $charges->map(function (StudentFeeCharge $charge): array {
                $discount = (float) $charge->discount + (float) ($charge->adjustment_amount ?? 0);
                $due = max(0, round((float) $charge->amount - $discount, 2));
                $paid = (float) ($charge->paid_amount ?? 0);

                return [
                    'id' => (string) $charge->getKey(),
                    'label' => $charge->schoolFee?->label ?? '',
                    'installment_label' => $charge->installment?->label,
                    'currency' => $charge->currency,
                    'amount' => (float) $charge->amount,
                    'discount' => $discount,
                    'due' => $due,
                    'paid' => $paid,
                    'balance' => max(0, round($due - $paid, 2)),
                ];
            })->values(),
            'payments' => $payments->map(function (StudentFeePayment $payment): array {
                $allocations = $payment->allocations->map(function ($allocation): array {
                    return [
                        'charge_id' => (string) $allocation->student_fee_charge_id,
                        'fee_label' => $allocation->charge?->schoolFee?->label ?? '',
                        'amount_applied' => (float) $allocation->amount_applied,
                        'currency_applied' => $allocation->currency_applied,
                    ];
                })->values();

                return [
                    'id' => (string) $payment->getKey(),
                    'school_id' => (string) $payment->establishment_id,
                    'student_id' => (string) $payment->student_id,
                    'charge_id' => (string) $payment->student_fee_charge_id,
                    'amount' => (float) $payment->amount_received,
                    'currency' => $payment->currency_received,
                    'amount_applied' => (float) $payment->amount_applied,
                    'currency_applied' => $payment->currency_applied,
                    'allocations' => $allocations,
                    'exchange_rate' => $payment->exchange_rate === null ? null : (float) $payment->exchange_rate,
                    'exchange_rate_date' => $payment->exchange_rate_date?->format('Y-m-d'),
                    'exchange_rate_scope' => $payment->exchange_rate_scope,
                    'channel' => $payment->channel,
                    'cashbox_id' => $payment->cashbox_id === null ? null : (string) $payment->cashbox_id,
                    'reference' => $payment->reference,
                    'receipt_no' => $payment->receipt_no,
                    'date' => $payment->paid_at?->toISOString(),
                    'recorded_by' => $payment->recordedBy?->name ?? '',
                    'status' => $payment->status,
                    'fee_label' => $allocations->pluck('fee_label')->filter()->unique()->join(', '),
                ];
            })->values(),
            'active_derogations' => $activeDerogations->map(fn ($item): array => [
                'id' => (string) $item->getKey(),
                'subject' => $item->subject,
                'approved_expiry_date' => $item->approved_expiry_date?->toDateString(),
            ])->values(),
            'evaluations' => $evaluations,
            'announcements' => $this->visibleAnnouncements($guardian)
                ->where('establishment_id', $student->establishment_id)
                ->map(fn (SchoolAnnouncement $announcement): array => $this->announcementPayload($announcement))
                ->values(),
        ];
    }

    /** @return Collection<int, SchoolAnnouncement> */
    private function visibleAnnouncements(Guardian $guardian): Collection
    {
        $studentIds = $guardian->students()
            ->where('students.status', 'actif')
            ->pluck('students.id');
        if ($studentIds->isEmpty()) {
            return collect();
        }

        $enrollments = StudentEnrollment::query()
            ->whereIn('student_id', $studentIds)
            ->where('is_current', true)
            ->whereHas('schoolYear', fn (Builder $query): Builder => $query->where('is_current', true))
            ->with('classroom.academicStructureNode.parent.parent.parent.parent.parent.parent')
            ->get();
        if ($enrollments->isEmpty()) {
            return collect();
        }

        $announcements = SchoolAnnouncement::query()
            ->whereIn('establishment_id', $enrollments->pluck('establishment_id')->unique())
            ->whereIn('audience', ['tous', 'parents'])
            ->where('published_at', '<=', now())
            ->with(['author', 'establishment'])
            ->latest('published_at')
            ->limit(500)
            ->get()
            ->filter(fn (SchoolAnnouncement $announcement): bool => $enrollments
                ->where('establishment_id', $announcement->establishment_id)
                ->contains(fn (StudentEnrollment $enrollment): bool => $this->enrollmentMatchesAnnouncement($enrollment, $announcement)))
            ->values();

        if ($announcements->isEmpty()) {
            return $announcements;
        }

        $readIds = DB::table('communique_reads')
            ->where('user_id', $guardian->user_id)
            ->whereIn('communique_id', $announcements->pluck('id'))
            ->pluck('communique_id')
            ->map(fn ($id): int => (int) $id)
            ->all();

        foreach ($announcements as $announcement) {
            $announcement->setAttribute('is_read', in_array((int) $announcement->getKey(), $readIds, true));
        }

        return $announcements;
    }

    private function enrollmentMatchesAnnouncement(StudentEnrollment $enrollment, SchoolAnnouncement $announcement): bool
    {
        $targetType = $announcement->target_type ?? 'school';
        $targetIds = array_map('intval', $announcement->target_ids ?? []);
        if ($targetType === 'school') {
            return true;
        }
        if ($targetType === 'classroom') {
            return in_array((int) $enrollment->classroom_id, $targetIds, true);
        }

        $node = $enrollment->classroom?->academicStructureNode;
        $visited = [];
        for ($depth = 0; $node !== null && $depth < 12; $depth++) {
            if (isset($visited[$node->getKey()])) {
                break;
            }
            $visited[$node->getKey()] = true;
            $kindMatches = $targetType === 'cycle'
                ? $node->kind === 'cycle'
                : in_array($node->kind, ['section', 'option', 'filiere'], true);
            if ($kindMatches && in_array((int) $node->getKey(), $targetIds, true)) {
                return true;
            }
            $node = $node->parent;
        }

        return false;
    }

    /** @return array<string, mixed> */
    private function announcementPayload(SchoolAnnouncement $announcement): array
    {
        return [
            'id' => (string) $announcement->getKey(),
            'school_id' => (string) $announcement->establishment_id,
            'school_name' => $announcement->establishment?->name ?? '',
            'school_logo_url' => $announcement->establishment?->logo_url,
            'title' => $announcement->title,
            'body' => $announcement->body,
            'audience' => $announcement->audience,
            'target_type' => $announcement->target_type ?? 'school',
            'target_ids' => $announcement->target_ids ?? [],
            'channels' => $announcement->channels ?? [],
            'published_at' => $announcement->published_at?->toISOString(),
            'author' => $announcement->author?->name ?? 'Administration',
            'is_read' => (bool) $announcement->getAttribute('is_read'),
        ];
    }

    /** @return array<string, array{due: string, paid: string, balance: string}> */
    private function amounts(Student $student, int|string|null $schoolYearId): array
    {
        $totals = [
            'USD' => ['due' => 0.0, 'paid' => 0.0, 'balance' => 0.0],
            'CDF' => ['due' => 0.0, 'paid' => 0.0, 'balance' => 0.0],
        ];

        if ($schoolYearId !== null) {
            $charges = StudentFeeCharge::query()
                ->where('establishment_id', $student->establishment_id)
                ->where('student_id', $student->getKey())
                ->where('school_year_id', $schoolYearId)
                ->whereNull('superseded_at')
                ->withSum('adjustments as adjustment_amount', 'amount')
                ->withSum(['paymentAllocations as paid_amount' => fn (Builder $query): Builder => $query
                    ->whereHas('payment', fn (Builder $paymentQuery): Builder => $paymentQuery->where('status', 'valide'))], 'amount_applied')
                ->get();

            foreach ($charges as $charge) {
                $currency = $charge->currency;
                if (! isset($totals[$currency])) {
                    continue;
                }

                $due = max(0, (float) $charge->amount - (float) $charge->discount - (float) ($charge->adjustment_amount ?? 0));
                $paid = (float) ($charge->paid_amount ?? 0);
                $totals[$currency]['due'] += $due;
                $totals[$currency]['paid'] += $paid;
            }
        }

        foreach ($totals as $currency => $currencyAmounts) {
            $due = round($currencyAmounts['due'], 2);
            $paid = round($currencyAmounts['paid'], 2);
            $totals[$currency] = [
                'due' => number_format($due, 2, '.', ''),
                'paid' => number_format($paid, 2, '.', ''),
                'balance' => number_format(max(0, $due - $paid), 2, '.', ''),
            ];
        }

        return $totals;
    }
}
