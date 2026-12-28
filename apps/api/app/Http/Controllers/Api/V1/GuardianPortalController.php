<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AcademicEvaluation;
use App\Models\Guardian;
use App\Models\Student;
use App\Models\StudentAttendance;
use App\Models\StudentFeeCharge;
use App\Models\StudentFeePayment;
use App\Models\StudentEnrollment;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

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

    public function show(Request $request, Student $student): JsonResponse
    {
        $guardian = $this->guardianFor($request);
        if ($guardian === null) {
            abort(404);
        }

        $linkedStudent = $guardian->students()
            ->where('students.id', $student->getKey())
            ->with('establishment.organization')
            ->firstOrFail();

        return response()->json(['data' => $this->detail($linkedStudent)]);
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
            'organization_name' => $establishment->organization?->name ?? '',
            'attendance_rate' => $attendance->isEmpty()
                ? null
                : round(($attendance->whereIn('status', ['present', 'retard'])->count() / $attendance->count()) * 100, 1),
            'absences' => $attendance->where('status', 'absent')->count(),
            'lates' => $attendance->where('status', 'retard')->count(),
            'amounts' => $amounts,
            // Official bulletin formulas are establishment-specific and are not inferred here.
            'latest_average' => null,
        ];
    }

    /** @return array<string, mixed> */
    private function detail(Student $student): array
    {
        $summary = $this->summary($student);
        $schoolYearId = $student->establishment->schoolYears()->where('is_current', true)->value('id');
        $enrollment = $schoolYearId === null ? null : $student->enrollments()
            ->where('school_year_id', $schoolYearId)
            ->where('is_current', true)
            ->with('classroom.academicStructureNode.parent.parent.parent.parent.parent')
            ->first();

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
            'evaluations' => $evaluations,
            'announcements' => $student->establishment->announcements()
                ->whereIn('audience', ['tous', 'parents'])
                ->where('published_at', '<=', now())
                ->with(['author', 'establishment'])
                ->latest('published_at')
                ->limit(100)
                ->get()
                ->map(fn ($announcement): array => [
                    'id' => (string) $announcement->getKey(),
                    'school_id' => (string) $announcement->establishment_id,
                    'school_name' => $announcement->establishment?->name ?? '',
                    'title' => $announcement->title,
                    'body' => $announcement->body,
                    'audience' => $announcement->audience,
                    'channels' => $announcement->channels ?? [],
                    'published_at' => $announcement->published_at?->toISOString(),
                    'author' => $announcement->author?->name ?? 'Administration',
                ])->values(),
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
