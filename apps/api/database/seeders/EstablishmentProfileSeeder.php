<?php

namespace Database\Seeders;

use App\Models\EstablishmentProfile;
use Illuminate\Database\Seeder;

class EstablishmentProfileSeeder extends Seeder
{
    public function run(): void
    {
        EstablishmentProfile::factory()->create();
    }
}
