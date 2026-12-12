<?php

namespace Database\Factories;

use App\Models\Guardian;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Guardian>
 */
class GuardianFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'user_id' => null,
            'full_name' => fake()->name(),
            'phone' => '+243'.fake()->numerify('#########'),
            'email' => fake()->safeEmail(),
            'profession' => fake()->jobTitle(),
            'address' => fake()->address(),
        ];
    }
}
