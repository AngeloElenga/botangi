<?php

namespace Database\Factories;

use App\Models\AcademicStructureNode;
use App\Models\Classroom;
use App\Models\Establishment;
use App\Models\SchoolYear;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Classroom>
 */
class ClassroomFactory extends Factory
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
            'academic_structure_node_id' => AcademicStructureNode::factory(),
            'name' => fake()->words(2, true),
            'capacity' => fake()->numberBetween(1, 60),
        ];
    }
}
