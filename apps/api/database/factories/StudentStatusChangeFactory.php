<?php

namespace Database\Factories;

use App\Models\Establishment;
use App\Models\Student;
use App\Models\StudentStatusChange;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<StudentStatusChange>
 */
class StudentStatusChangeFactory extends Factory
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
            'changed_by_user_id' => User::factory(),
            'previous_status' => 'actif',
            'new_status' => 'suspendu',
            'reason' => fake()->sentence(),
            'changed_at' => now(),
        ];
    }
}
