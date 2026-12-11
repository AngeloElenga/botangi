<?php

namespace Database\Factories;

use App\Models\Establishment;
use App\Models\SchoolYear;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<SchoolYear>
 */
class SchoolYearFactory extends Factory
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
            'label' => (string) fake()->year().'-'.((int) fake()->year() + 1),
            'start_date' => null,
            'end_date' => null,
            'is_current' => false,
        ];
    }
}
