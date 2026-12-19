<?php

namespace Database\Factories;

use App\Models\Establishment;
use App\Models\StaffFunction;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<StaffFunction>
 */
class StaffFunctionFactory extends Factory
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
            'label' => fake()->unique()->jobTitle(),
            'category' => fake()->randomElement(StaffFunction::CATEGORIES),
            'is_active' => true,
        ];
    }
}
