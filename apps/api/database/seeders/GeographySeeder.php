<?php

namespace Database\Seeders;

use App\Models\City;
use App\Models\Commune;
use App\Models\Province;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

class GeographySeeder extends Seeder
{
    public function run(): void
    {
        $data = require database_path('data/rdc_geographie.php');

        foreach ($data as $provinceName => $cities) {
            $province = Province::query()->updateOrCreate(
                ['slug' => Str::slug($provinceName)],
                ['name' => $provinceName],
            );

            foreach ($cities as $cityName => [$kind, $isCapital, $latitude, $longitude, $communes]) {
                $city = City::query()->updateOrCreate(
                    ['province_id' => $province->getKey(), 'slug' => Str::slug($cityName)],
                    [
                        'name' => $cityName,
                        'kind' => $kind,
                        'is_capital' => $isCapital,
                        'latitude' => $latitude,
                        'longitude' => $longitude,
                    ],
                );

                $communesByDistrict = array_is_list($communes) ? [null => $communes] : $communes;

                foreach ($communesByDistrict as $district => $names) {
                    foreach ($names as $communeName) {
                        Commune::query()->updateOrCreate(
                            ['city_id' => $city->getKey(), 'slug' => Str::slug($communeName)],
                            ['name' => $communeName, 'district' => $district === '' ? null : $district],
                        );
                    }
                }
            }
        }
    }
}
