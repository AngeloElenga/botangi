<?php

namespace Database\Factories;

use App\Models\Establishment;
use App\Models\SchoolFee;
use App\Models\SchoolYear;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<SchoolFee>
 */
class SchoolFeeFactory extends Factory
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
            'category_label' => fake()->words(2, true),
            'label' => fake()->sentence(3),
            'amount' => fake()->randomFloat(2, 1, 1000),
            'currency' => 'USD',
            'period_label' => 'Annuel',
            'idempotency_key' => (string) Str::uuid(),
            'request_fingerprint' => hash('sha256', (string) Str::uuid()),
            'created_by_user_id' => null,
        ];
    }

    public function forSchoolYear(SchoolYear $schoolYear): static
    {
        return $this->state([
            'establishment_id' => $schoolYear->establishment_id,
            'school_year_id' => $schoolYear->getKey(),
        ]);
    }
}
