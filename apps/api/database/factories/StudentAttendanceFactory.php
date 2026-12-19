<?php

namespace Database\Factories;

use App\Models\Classroom;
use App\Models\Establishment;
use App\Models\SchoolYear;
use App\Models\Student;
use App\Models\StudentAttendance;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<StudentAttendance>
 */
class StudentAttendanceFactory extends Factory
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
            'classroom_id' => Classroom::factory(),
            'student_id' => Student::factory(),
            'session_id' => 'journee',
            'date' => now()->toDateString(),
            'status' => 'present',
            'justification' => 'aucune',
            'recorded_at' => now(),
        ];
    }
}
