<?php

namespace Database\Factories;

use App\Models\SchoolFee;
use App\Models\SchoolFeeTarget;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<SchoolFeeTarget>
 */
class SchoolFeeTargetFactory extends Factory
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
            'target_type' => 'all',
            'target_id' => null,
        ];
    }
}
