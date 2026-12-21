<?php

namespace App\Actions;

use App\Models\AcademicStructureNode;
use App\Models\FeeInstallment;
use App\Models\SchoolFee;
use App\Models\SchoolYear;
use App\Models\StudentEnrollment;
use App\Models\StudentFeeCharge;
use Illuminate\Validation\ValidationException;

class ApplySchoolFeesToEnrollmentAction
{
    public function handle(SchoolYear $schoolYear, StudentEnrollment $enrollment): void
    {
        if (
            (string) $enrollment->school_year_id !== (string) $schoolYear->getKey()
            || (string) $enrollment->establishment_id !== (string) $schoolYear->establishment_id
            || ! $enrollment->is_current
            || $enrollment->student?->status !== 'actif'
        ) {
            return;
        }

        $matchingFees = $schoolYear->schoolFees()
            ->with(['targets', 'installments'])
            ->get()
            ->map(fn (SchoolFee $fee): array => [
                'fee' => $fee,
                'specificity' => $this->feeSpecificityForEnrollment($fee, $enrollment),
            ])
            ->filter(fn (array $match): bool => $match['specificity'] !== null)
            ->groupBy(fn (array $match): string => $this->categoryKey($match['fee']));

        $selectedFees = collect();
        $supersededFeeIds = [];
        foreach ($matchingFees as $categoryMatches) {
            $highestSpecificity = $categoryMatches->max('specificity');
            foreach ($categoryMatches as $match) {
                /** @var SchoolFee $fee */
                $fee = $match['fee'];
                if ($match['specificity'] === $highestSpecificity) {
                    $selectedFees->push($fee);
                } else {
                    $supersededFeeIds[] = $fee->getKey();
                }
            }
        }

        $this->removeSupersededUnpaidCharges($schoolYear, $enrollment, $supersededFeeIds);

        foreach ($selectedFees as $fee) {
            $installments = $fee->installments;
            if ($installments->isEmpty()) {
                $installments = collect([FeeInstallment::query()->firstOrCreate(
                    ['school_fee_id' => $fee->getKey(), 'position' => 1],
                    ['label' => $fee->period_label ?: 'Annuel', 'amount' => $fee->amount],
                )]);
            }

            foreach ($installments as $installment) {
                StudentFeeCharge::query()->firstOrCreate(
                    [
                        'fee_installment_id' => $installment->getKey(),
                        'student_id' => $enrollment->student_id,
                    ],
                    [
                        'establishment_id' => $schoolYear->establishment_id,
                        'school_year_id' => $schoolYear->getKey(),
                        'school_fee_id' => $fee->getKey(),
                        'student_enrollment_id' => $enrollment->getKey(),
                        'amount' => $installment->amount,
                        'discount' => 0,
                        'currency' => $fee->currency,
                    ],
                );
            }
        }
    }

    private function categoryKey(SchoolFee $fee): string
    {
        if ($fee->fee_category_id !== null) {
            return 'category:'.$fee->fee_category_id;
        }

        return 'legacy:'.mb_strtolower(trim((string) $fee->category_label));
    }

    private function feeSpecificityForEnrollment(SchoolFee $fee, StudentEnrollment $enrollment): ?int
    {
        $targets = $fee->targets;
        if ($targets->isEmpty() || $targets->contains(fn ($target): bool => $target->target_type === 'all')) {
            return 0;
        }

        $classroom = $enrollment->classroom ?? $enrollment->classroom()->with('academicStructureNode')->first();
        if ($classroom === null) {
            return null;
        }

        $bestSpecificity = null;
        foreach ($targets as $target) {
            if ($target->target_type === 'class' && (string) $target->target_id === (string) $classroom->getKey()) {
                $bestSpecificity = max($bestSpecificity ?? 0, 3000);
            }
        }

        $structureById = [];
        $node = $classroom->academicStructureNode;
        $distance = 0;
        while ($node instanceof AcademicStructureNode) {
            $structureById[(string) $node->getKey()] = [
                'kind' => $node->kind,
                'distance' => $distance,
            ];
            $node = $node->parent;
            $distance++;
        }

        foreach ($targets as $target) {
            $matchedNode = $structureById[(string) $target->target_id] ?? null;
            if ($matchedNode === null || $matchedNode['kind'] !== $target->target_type) {
                continue;
            }

            $scopePriority = $target->target_type === 'cycle' ? 1000 : 2000;
            $specificity = $scopePriority + (100 - min(99, $matchedNode['distance']));
            $bestSpecificity = max($bestSpecificity ?? 0, $specificity);
        }

        return $bestSpecificity;
    }

    /** @param array<int, int|string> $feeIds */
    private function removeSupersededUnpaidCharges(SchoolYear $schoolYear, StudentEnrollment $enrollment, array $feeIds): void
    {
        if ($feeIds === []) {
            return;
        }

        $charges = StudentFeeCharge::query()
            ->where('school_year_id', $schoolYear->getKey())
            ->where('student_id', $enrollment->student_id)
            ->whereIn('school_fee_id', $feeIds)
            ->whereNull('superseded_at')
            ->with(['payments', 'paymentAllocations'])
            ->get();

        if ($charges->contains(fn (StudentFeeCharge $charge): bool => $charge->payments->isNotEmpty() || $charge->paymentAllocations->isNotEmpty())) {
            throw ValidationException::withMessages([
                'targets' => ['Un tarif de cette rubrique a déjà un paiement lié. Annulez ou régularisez ce paiement avant de remplacer le tarif par une portée plus précise.'],
            ]);
        }

        $charges->each->update(['superseded_at' => now()]);
    }
}
