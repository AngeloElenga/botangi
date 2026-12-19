<?php

namespace Database\Factories;

use App\Models\StaffFunction;
use App\Models\StaffMember;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<StaffMember>
 */
class StaffMemberFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'staff_function_id' => StaffFunction::factory(),
            'establishment_id' => fn (array $attributes): int => (int) StaffFunction::query()
                ->findOrFail($attributes['staff_function_id'])
                ->establishment_id,
            'matricule' => fake()->unique()->bothify('BOT-P-######'),
            'registration_key' => null,
            'registration_fingerprint' => null,
            'last_name' => fake()->lastName(),
            'first_name' => fake()->firstName(),
            'gender' => fake()->randomElement(['M', 'F']),
            'phone' => '+243'.fake()->numerify('#########'),
            'email' => fake()->safeEmail(),
            'status' => 'actif',
            'scheduled_start' => '07:30',
            'scheduled_end' => '15:30',
            'hired_at' => fake()->dateTimeBetween('-15 years', 'now')->format('Y-m-d'),
        ];
    }
}
