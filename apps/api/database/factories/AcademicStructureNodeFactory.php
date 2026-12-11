<?php

namespace Database\Factories;

use App\Models\AcademicStructureNode;
use App\Models\SchoolYear;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<AcademicStructureNode>
 */
class AcademicStructureNodeFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'school_year_id' => SchoolYear::factory(),
            'parent_id' => null,
            'kind' => 'cycle',
            'label' => fake()->words(2, true),
            'position' => 0,
            'is_active' => true,
        ];
    }
}
