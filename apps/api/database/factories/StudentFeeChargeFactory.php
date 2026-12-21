<?php

namespace Database\Factories;

use App\Models\Establishment;
use App\Models\SchoolFee;
use App\Models\SchoolYear;
use App\Models\Student;
use App\Models\StudentFeeCharge;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<StudentFeeCharge>
 */
class StudentFeeChargeFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'establishment_id' => Establishment::factory(),
            'school_year_id' => SchoolYear::factory(),
            'school_fee_id' => SchoolFee::factory(),
            'fee_installment_id' => null,
            'student_id' => Student::factory(),
            'student_enrollment_id' => null,
            'amount' => fake()->randomFloat(2, 1, 1000),
            'discount' => 0,
            'currency' => 'USD',
        ];
    }

    public function forFeeAndStudent(SchoolFee $fee, Student $student): static
    {
        return $this->state([
            'establishment_id' => $fee->establishment_id,
            'school_year_id' => $fee->school_year_id,
            'school_fee_id' => $fee->getKey(),
            'student_id' => $student->getKey(),
            'amount' => $fee->amount,
            'currency' => $fee->currency,
        ]);
    }
}
