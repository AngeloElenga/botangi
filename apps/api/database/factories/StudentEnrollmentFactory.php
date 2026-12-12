<?php

namespace Database\Factories;

use App\Models\Classroom;
use App\Models\Establishment;
use App\Models\SchoolYear;
use App\Models\Student;
use App\Models\StudentEnrollment;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<StudentEnrollment>
 */
class StudentEnrollmentFactory extends Factory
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
            'student_id' => Student::factory(),
            'school_year_id' => SchoolYear::factory(),
            'classroom_id' => Classroom::factory(),
            'type' => 'inscription',
            'is_current' => true,
            'enrolled_at' => now()->toDateString(),
            'note' => null,
        ];
    }
}
