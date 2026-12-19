<?php

namespace Database\Factories;

use App\Models\Establishment;
use App\Models\StaffMember;
use App\Models\StaffPresence;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<StaffPresence>
 */
class StaffPresenceFactory extends Factory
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
            'staff_member_id' => StaffMember::factory(),
            'date' => now()->toDateString(),
            'status' => 'present',
            'justification' => 'aucune',
            'method' => 'manuel',
            'recorded_at' => now(),
        ];
    }
}
