<?php

namespace App\Services;

use App\Models\EstablishmentProfile;
use App\Models\SchoolYear;
use Illuminate\Support\Str;

class AcademicStructureTemplateGenerator
{
    /**
     * @var array<string, list<array{label: string, levels: list<string>}>>
     */
    private const TEMPLATES = [
        'primaire' => [
            [
                'label' => 'Enseignement primaire',
                'levels' => ['1re année', '2e année', '3e année', '4e année', '5e année', '6e année'],
            ],
        ],
        'secondaire_general' => [
            [
                'label' => 'Cycle terminal de l’éducation de base (CTEB)',
                'levels' => ['7e année', '8e année'],
            ],
            [
                'label' => 'Humanités générales',
                'levels' => ['1re année', '2e année', '3e année', '4e année'],
            ],
        ],
        'itm_a2' => [
            [
                'label' => 'Humanités techniques — A2',
                'levels' => ['1re A2', '2e A2', '3e A2', '4e A2'],
            ],
        ],
    ];

    public function generateFor(SchoolYear $schoolYear, ?EstablishmentProfile $profile): int
    {
        if ($profile === null || $schoolYear->structureNodes()->exists()) {
            return 0;
        }

        $templateKeys = $this->templateKeysFor($profile->school_type);

        if ($templateKeys === []) {
            return 0;
        }

        $createdCount = 0;

        foreach ($templateKeys as $templateKey) {
            foreach (self::TEMPLATES[$templateKey] as $cyclePosition => $cycleTemplate) {
                $cycle = $schoolYear->structureNodes()->create([
                    'parent_id' => null,
                    'kind' => 'cycle',
                    'label' => $cycleTemplate['label'],
                    'position' => $cyclePosition,
                    'is_active' => true,
                ]);
                $createdCount++;

                foreach ($cycleTemplate['levels'] as $levelPosition => $levelLabel) {
                    $schoolYear->structureNodes()->create([
                        'parent_id' => $cycle->id,
                        'kind' => 'niveau',
                        'label' => $levelLabel,
                        'position' => $levelPosition,
                        'is_active' => true,
                    ]);
                    $createdCount++;
                }
            }
        }

        return $createdCount;
    }

    /** @return list<string> */
    private function templateKeysFor(string $schoolType): array
    {
        $normalizedType = Str::of($schoolType)
            ->ascii()
            ->lower()
            ->replaceMatches('/[^a-z0-9]+/', ' ')
            ->squish()
            ->toString();

        if ($this->isInstitutTechniqueMedical($normalizedType)) {
            return ['itm_a2'];
        }

        $templateKeys = [];

        if (str_contains($normalizedType, 'primaire')) {
            $templateKeys[] = 'primaire';
        }

        $isGeneralSecondaryProfile = str_contains($normalizedType, 'secondaire general')
            || (str_contains($normalizedType, 'secondaire')
                && ! str_contains($normalizedType, 'technique')
                && ! str_contains($normalizedType, 'professionnel'));

        if ($isGeneralSecondaryProfile) {
            $templateKeys[] = 'secondaire_general';
        }

        return array_values(array_unique($templateKeys));
    }

    private function isInstitutTechniqueMedical(string $normalizedType): bool
    {
        return $normalizedType === 'itm'
            || $normalizedType === 'institut technique medical'
            || $normalizedType === 'institut technique medical a2'
            || $normalizedType === 'institut technique medical itm'
            || $normalizedType === 'institut technique medical itm a2';
    }
}
