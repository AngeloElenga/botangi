<?php

namespace Database\Factories;

use App\Models\EstablishmentProfileOption;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<EstablishmentProfileOption>
 */
class EstablishmentProfileOptionFactory extends Factory
{
    public function definition(): array
    {
        return [
            'organization_id' => null,
            'field' => EstablishmentProfileOption::SCHOOL_TYPE,
            'label' => fake()->unique()->words(2, true),
            'is_active' => true,
        ];
    }
}
