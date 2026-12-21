<?php

namespace Database\Factories;

use App\Models\Establishment;
use App\Models\FeeCategory;
use App\Models\SchoolYear;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<FeeCategory>
 */
class FeeCategoryFactory extends Factory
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
            'name' => fake()->words(2, true),
            'code' => fake()->unique()->slug(2),
            'reference_currency' => 'USD',
            'is_required' => false,
            'display_order' => 0,
            'is_active' => true,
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
