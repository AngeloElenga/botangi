<?php

namespace Database\Factories;

use App\Models\Establishment;
use App\Models\SchoolFee;
use App\Models\SchoolYear;
use App\Models\Student;
use App\Models\StudentFeeCharge;
use App\Models\StudentFeePayment;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<StudentFeePayment>
 */
class StudentFeePaymentFactory extends Factory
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
            'student_fee_charge_id' => StudentFeeCharge::factory(),
            'student_id' => Student::factory(),
            'receipt_no' => 'REC-'.strtoupper((string) Str::ulid()),
            'idempotency_key' => (string) Str::uuid(),
            'request_fingerprint' => hash('sha256', (string) Str::uuid()),
            'amount_received' => fake()->randomFloat(2, 1, 1000),
            'currency_received' => 'USD',
            'amount_applied' => fake()->randomFloat(2, 1, 1000),
            'currency_applied' => 'USD',
            'exchange_rate' => null,
            'exchange_rate_date' => null,
            'exchange_rate_scope' => null,
            'channel' => 'especes',
            'reference' => null,
            'status' => 'valide',
            'paid_at' => now(),
            'recorded_by_user_id' => null,
            'cancelled_at' => null,
            'cancelled_by_user_id' => null,
            'cancel_reason' => null,
        ];
    }

    public function forCharge(StudentFeeCharge $charge): static
    {
        return $this->state([
            'establishment_id' => $charge->establishment_id,
            'school_year_id' => $charge->school_year_id,
            'school_fee_id' => $charge->school_fee_id,
            'student_fee_charge_id' => $charge->getKey(),
            'student_id' => $charge->student_id,
            'amount_applied' => $charge->amount,
            'currency_applied' => $charge->currency,
        ]);
    }
}
