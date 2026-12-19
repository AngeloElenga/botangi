<?php

namespace App\Actions;

use App\Models\SchoolFee;
use App\Models\SchoolYear;
use App\Models\StudentEnrollment;
use App\Models\StudentFeeCharge;

class ApplySchoolFeesToEnrollmentAction
{
    public function handle(SchoolYear $schoolYear, StudentEnrollment $enrollment, ?SchoolFee $onlyFee = null): void
    {
        if (
            (string) $enrollment->school_year_id !== (string) $schoolYear->getKey()
            || (string) $enrollment->establishment_id !== (string) $schoolYear->establishment_id
            || ! $enrollment->is_current
            || $enrollment->student?->status !== 'actif'
        ) {
            return;
        }

        foreach ($onlyFee === null ? $schoolYear->schoolFees()->get() : collect([$onlyFee]) as $fee) {
            StudentFeeCharge::query()->firstOrCreate(
                [
                    'school_fee_id' => $fee->getKey(),
                    'student_id' => $enrollment->student_id,
                ],
                [
                    'establishment_id' => $schoolYear->establishment_id,
                    'school_year_id' => $schoolYear->getKey(),
                    'student_enrollment_id' => $enrollment->getKey(),
                    'amount' => $fee->amount,
                    'discount' => 0,
                    'currency' => $fee->currency,
                ],
            );
        }
    }
}
