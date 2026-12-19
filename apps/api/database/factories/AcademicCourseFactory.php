<?php

namespace Database\Factories;

use App\Models\AcademicCourse;
use App\Models\AcademicStructureNode;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<AcademicCourse>
 */
class AcademicCourseFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'academic_structure_node_id' => AcademicStructureNode::factory()->state(['kind' => 'niveau']),
            'code' => fake()->unique()->bothify('CRS###'),
            'label' => fake()->words(2, true),
            'activity_type' => null,
            'is_active' => true,
        ];
    }
}
