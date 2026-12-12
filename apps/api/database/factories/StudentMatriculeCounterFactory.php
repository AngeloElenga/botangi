<?php

namespace Database\Factories;

use App\Models\Establishment;
use App\Models\StudentMatriculeCounter;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<StudentMatriculeCounter>
 */
class StudentMatriculeCounterFactory extends Factory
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
            'entry_year' => (int) now()->format('Y'),
            'last_number' => 0,
        ];
    }
}
