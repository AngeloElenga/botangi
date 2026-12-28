<?php

namespace App\Services;

use App\Models\AcademicStructureNode;
use App\Models\EstablishmentProfile;
use App\Models\SchoolYear;
use Illuminate\Support\Str;

class AcademicStructureTemplateGenerator
{
    public function __construct(private AcademicModuleCatalog $moduleCatalog) {}

    /**
     * @var array<string, list<array{label: string, levels?: list<string>, branches?: list<array<string, mixed>>}>>
     */
    private const TEMPLATES = [
        'maternelle' => [
            [
                'label' => 'Enseignement maternel',
                'levels' => ['1re année', '2e année', '3e année'],
            ],
        ],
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
                'branches' => [
                    [
                        'kind' => 'section',
                        'label' => 'Scientifique',
                        'position' => 0,
                        'children' => [
                            [
                                'kind' => 'option',
                                'label' => 'Biologie-Chimie',
                                'position' => 0,
                                'levels' => ['1re année', '2e année', '3e année', '4e année'],
                            ],
                        ],
                    ],
                    [
                        'kind' => 'section',
                        'label' => 'Pédagogique',
                        'position' => 1,
                        'children' => [
                            [
                                'kind' => 'option',
                                'label' => 'Pédagogie générale',
                                'position' => 0,
                                'levels' => ['1re année', '2e année', '3e année', '4e année'],
                            ],
                        ],
                    ],
                ],
            ],
        ],
        'itm_a2' => [
            [
                'label' => 'Humanités techniques (ITM)',
                'branches' => [
                    [
                        'kind' => 'section',
                        'label' => 'Sciences de santé',
                        'position' => 0,
                    ],
                ],
            ],
        ],
    ];

    public function generateFor(SchoolYear $schoolYear, ?EstablishmentProfile $profile): int
    {
        if ($profile === null) {
            return 0;
        }

        if ($profile->academic_modules !== null) {
            return $this->generateTemplate($schoolYear, $profile);
        }

        if ($schoolYear->structureNodes()->exists() && count($this->templateKeysFor($profile->school_type)) < 2) {
            return 0;
        }

        return $this->generateTemplate($schoolYear, $profile);
    }

    /**
     * Append missing starter nodes without deleting or changing the establishment's current structure.
     */
    public function completeFor(SchoolYear $schoolYear, ?EstablishmentProfile $profile): int
    {
        if ($profile === null) {
            return 0;
        }

        return $this->generateTemplate($schoolYear, $profile);
    }

    public function hasTemplateFor(?EstablishmentProfile $profile): bool
    {
        return $profile !== null && (
            ($profile->academic_modules !== null && $profile->academic_modules !== [])
            || $this->templateKeysFor($profile->school_type) !== []
        );
    }

    private function generateTemplate(SchoolYear $schoolYear, EstablishmentProfile $profile): int
    {
        $templates = $profile->academic_modules !== null
            ? $this->moduleCatalog->templates(
                $profile->academic_modules,
                $profile->academic_options ?? [],
                $profile->custom_academic_options ?? [],
            )
            : $this->legacyTemplatesFor($profile->school_type);
        $createdCount = 0;
        $cyclePosition = 0;

        foreach ($templates as $cycleTemplate) {
            [$cycle, $wasCreated] = $this->ensureNode(
                $schoolYear,
                null,
                'cycle',
                $cycleTemplate['label'],
                $cyclePosition,
            );
            $createdCount += (int) $wasCreated;
            if (! $wasCreated && $cycle->position !== $cyclePosition) {
                $cycle->update(['position' => $cyclePosition]);
            }
            $cyclePosition++;

            foreach ($cycleTemplate['levels'] ?? [] as $levelPosition => $levelLabel) {
                [, $wasCreated] = $this->ensureNode(
                    $schoolYear,
                    $cycle->id,
                    'niveau',
                    $levelLabel,
                    $levelPosition,
                );
                $createdCount += (int) $wasCreated;
            }

            foreach ($cycleTemplate['branches'] ?? [] as $branch) {
                $createdCount += $this->createBranch($schoolYear, $cycle->id, $branch);
            }
        }

        return $createdCount;
    }

    /**
     * @return list<array{label: string, levels?: list<string>, branches?: list<array<string, mixed>>}>
     */
    private function legacyTemplatesFor(string $schoolType): array
    {
        $templates = [];
        foreach ($this->templateKeysFor($schoolType) as $templateKey) {
            foreach (self::TEMPLATES[$templateKey] as $cycleTemplate) {
                $templates[] = $cycleTemplate;
            }
        }

        return $templates;
    }

    /**
     * @param  array{kind: string, label: string, position: int, levels?: list<string>, children?: list<array<string, mixed>>}  $branch
     */
    private function createBranch(SchoolYear $schoolYear, int $parentId, array $branch): int
    {
        [$node, $wasCreated] = $this->ensureNode(
            $schoolYear,
            $parentId,
            $branch['kind'],
            $branch['label'],
            $branch['position'],
        );
        $createdCount = (int) $wasCreated;

        foreach ($branch['levels'] ?? [] as $levelPosition => $levelLabel) {
            [, $levelWasCreated] = $this->ensureNode(
                $schoolYear,
                $node->id,
                'niveau',
                $levelLabel,
                $levelPosition,
            );
            $createdCount += (int) $levelWasCreated;
        }

        foreach ($branch['children'] ?? [] as $child) {
            $createdCount += $this->createBranch($schoolYear, $node->id, $child);
        }

        return $createdCount;
    }

    /** @return array{AcademicStructureNode, bool} */
    private function ensureNode(
        SchoolYear $schoolYear,
        ?int $parentId,
        string $kind,
        string $label,
        int $position,
    ): array {
        $node = $schoolYear->structureNodes()
            ->where('parent_id', $parentId)
            ->where('kind', $kind)
            ->whereRaw('LOWER(label) = ?', [mb_strtolower($label)])
            ->first();

        if ($node instanceof AcademicStructureNode) {
            return [$node, false];
        }

        return [
            $schoolYear->structureNodes()->create([
                'parent_id' => $parentId,
                'kind' => $kind,
                'label' => $label,
                'position' => $position,
                'is_active' => true,
            ]),
            true,
        ];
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

        if ($this->isComplexeScolaire($normalizedType)) {
            return ['maternelle', 'primaire', 'secondaire_general'];
        }

        $templateKeys = [];

        if (str_contains($normalizedType, 'maternelle')) {
            $templateKeys[] = 'maternelle';
        }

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

    private function isComplexeScolaire(string $normalizedType): bool
    {
        return str_contains($normalizedType, 'complexe scolaire')
            || str_contains($normalizedType, 'maternelle primaire et secondaire');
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
