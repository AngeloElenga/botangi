<?php

namespace Database\Factories;

use App\Models\StudentFeeCharge;
use App\Models\StudentFeePayment;
use App\Models\StudentFeePaymentAllocation;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<StudentFeePaymentAllocation>
 */
class StudentFeePaymentAllocationFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'student_fee_payment_id' => StudentFeePayment::factory(),
            'student_fee_charge_id' => StudentFeeCharge::factory(),
            'amount_applied' => fake()->randomFloat(2, 1, 1000),
            'currency_applied' => 'USD',
        ];
    }
}
