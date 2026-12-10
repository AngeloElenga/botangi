<?php

namespace Database\Factories;

use App\Models\Role;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Role>
 */
class RoleFactory extends Factory
{
    public function definition(): array
    {
        return [
            'code' => fake()->unique()->slug(2),
            'name' => fake()->jobTitle(),
            'scope' => fake()->randomElement([
                Role::SCOPE_PLATFORM,
                Role::SCOPE_ORGANIZATION,
                Role::SCOPE_ESTABLISHMENT,
            ]),
            'description' => fake()->sentence(),
            'is_system' => false,
        ];
    }
}
