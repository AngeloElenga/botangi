<?php

namespace Database\Seeders;

use App\Models\City;
use App\Models\Quartier;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

class KinshasaQuartiersSeeder extends Seeder
{
    public function run(): void
    {
        $city = City::query()
            ->where('slug', 'kinshasa')
            ->whereHas('province', fn ($query) => $query->where('slug', 'kinshasa'))
            ->first();

        if ($city === null) {
            return;
        }

        $data = require database_path('data/kinshasa_quartiers.php');

        foreach ($data as $communeName => $quartiers) {
            $commune = $city->communes()->where('slug', Str::slug($communeName))->first();
            if ($commune === null) {
                continue;
            }

            foreach ($quartiers as $name) {
                Quartier::query()->updateOrCreate(
                    ['commune_id' => $commune->getKey(), 'slug' => Str::slug($name)],
                    ['name' => $name],
                );
            }
        }
    }
}
