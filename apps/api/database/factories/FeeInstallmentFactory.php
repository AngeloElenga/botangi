<?php

namespace Database\Factories;

use App\Models\FeeInstallment;
use App\Models\SchoolFee;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<FeeInstallment>
 */
class FeeInstallmentFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'school_fee_id' => SchoolFee::factory(),
            'academic_period_id' => null,
            'label' => 'Annuel',
            'position' => 1,
            'amount' => fake()->randomFloat(2, 1, 1000),
            'due_date' => null,
        ];
    }
}
