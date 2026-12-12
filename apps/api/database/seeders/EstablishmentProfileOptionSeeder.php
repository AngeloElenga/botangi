<?php

namespace Database\Seeders;

use App\Models\EstablishmentProfile;
use App\Models\EstablishmentProfileOption;
use Illuminate\Database\Seeder;

class EstablishmentProfileOptionSeeder extends Seeder
{
    public function run(): void
    {
        $defaults = [
            EstablishmentProfileOption::SCHOOL_TYPE => [
                'Maternelle',
                'Primaire',
                'Secondaire général',
                'Secondaire technique et professionnel (ITM, ITI, ITP...)',
                'Institut technique médical (ITM)',
                'Secondaire général, technique et professionnel',
                'Maternelle et primaire',
                'Primaire et secondaire',
                'Maternelle, primaire et secondaire',
                'Centre de formation professionnelle',
                'Établissement d’enseignement supérieur et universitaire (ISTM, ISP, Université...)',
                'Autre',
            ],
            EstablishmentProfileOption::ADMINISTRATIVE_STATUS => [
                'Public',
                EstablishmentProfile::STATUS_PUBLIC_CONVENTIONNE,
                'Privé',
                'Conventionné',
                'Confessionnel',
                'Communautaire',
                'Autre',
            ],
        ];

        foreach ($defaults as $field => $labels) {
            foreach ($labels as $label) {
                EstablishmentProfileOption::query()->firstOrCreate([
                    'organization_id' => null,
                    'field' => $field,
                    'label' => $label,
                ], ['is_active' => true]);
            }
        }

        EstablishmentProfile::query()
            ->select(['school_type', 'administrative_status'])
            ->distinct()
            ->get()
            ->each(function (EstablishmentProfile $profile): void {
                foreach ([
                    EstablishmentProfileOption::SCHOOL_TYPE => $profile->school_type,
                    EstablishmentProfileOption::ADMINISTRATIVE_STATUS => $profile->administrative_status,
                ] as $field => $label) {
                    if (! is_string($label) || trim($label) === '') {
                        continue;
                    }

                    EstablishmentProfileOption::query()->firstOrCreate([
                        'organization_id' => null,
                        'field' => $field,
                        'label' => trim($label),
                    ], ['is_active' => true]);
                }
            });
    }
}
