<?php

namespace Database\Factories;

use App\Models\Establishment;
use App\Models\Student;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Student>
 */
class StudentFactory extends Factory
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
            'matricule' => fake()->unique()->bothify('BOT-##-####'),
            'numero_officiel_etat' => null,
            'last_name' => fake()->lastName(),
            'post_name' => fake()->lastName(),
            'first_name' => fake()->firstName(),
            'gender' => fake()->randomElement(['M', 'F']),
            'birth_date' => fake()->dateTimeBetween('-18 years', '-5 years')->format('Y-m-d'),
            'birth_place' => fake()->city(),
            'address' => fake()->address(),
            'status' => 'actif',
        ];
    }
}
