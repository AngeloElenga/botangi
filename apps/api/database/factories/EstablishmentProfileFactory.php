<?php

namespace Database\Factories;

use App\Models\Establishment;
use App\Models\EstablishmentProfile;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<EstablishmentProfile>
 */
class EstablishmentProfileFactory extends Factory
{
    public function definition(): array
    {
        return [
            'establishment_id' => Establishment::factory(),
            'school_type' => fake()->word(),
            'administrative_status' => null,
            'management_network' => null,
            'valid_from' => null,
            'valid_until' => null,
        ];
    }
}
