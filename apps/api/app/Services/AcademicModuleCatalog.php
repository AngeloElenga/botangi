<?php

namespace App\Services;

use Illuminate\Validation\ValidationException;

class AcademicModuleCatalog
{
    /**
     * @return list<array{
     *     id: string,
     *     label: string,
     *     profile_label: string,
     *     cycle_label: string,
     *     levels?: list<string>,
     *     options?: list<array{id: string, section: string, label: string, kind: string, levels: list<string>}>,
     *     custom_kind?: string,
     *     custom_section?: string
     * }>
     */
    public function all(): array
    {
        $humanities = ['1re année', '2e année', '3e année', '4e année'];
        $a2 = ['1re année', '2e année', '3e année', '4e année'];
        $a3 = ['1re année', '2e année', '3e année'];

        return [
            [
                'id' => 'maternelle',
                'label' => 'Maternelle',
                'profile_label' => 'Maternelle',
                'cycle_label' => 'Enseignement maternel',
                'levels' => ['1re année', '2e année', '3e année'],
            ],
            [
                'id' => 'primaire',
                'label' => 'Primaire',
                'profile_label' => 'Primaire',
                'cycle_label' => 'Enseignement primaire',
                'levels' => ['1re année', '2e année', '3e année', '4e année', '5e année', '6e année'],
            ],
            [
                'id' => 'cteb',
                'label' => 'Secondaire CTEB',
                'profile_label' => 'Cycle terminal de l’éducation de base (CTEB)',
                'cycle_label' => 'Cycle terminal de l’éducation de base (CTEB)',
                'levels' => ['7e année', '8e année'],
            ],
            [
                'id' => 'humanites_generales',
                'label' => 'Humanités générales',
                'profile_label' => 'Secondaire général',
                'cycle_label' => 'Humanités générales',
                'options' => [
                    ['id' => 'latin_philo', 'section' => 'Littéraire', 'label' => 'Latin-Philo', 'kind' => 'option', 'levels' => $humanities],
                    ['id' => 'biologie_chimie', 'section' => 'Scientifique', 'label' => 'Biologie-Chimie', 'kind' => 'option', 'levels' => $humanities],
                    ['id' => 'math_physique', 'section' => 'Scientifique', 'label' => 'Math-Physique', 'kind' => 'option', 'levels' => $humanities],
                    ['id' => 'pedagogie_generale', 'section' => 'Pédagogique', 'label' => 'Pédagogie Générale', 'kind' => 'option', 'levels' => $humanities],
                    ['id' => 'education_physique', 'section' => 'Pédagogique', 'label' => 'Éducation Physique', 'kind' => 'option', 'levels' => $humanities],
                ],
                'custom_kind' => 'option',
                'custom_section' => 'Options personnalisées',
            ],
            [
                'id' => 'humanites_techniques',
                'label' => 'Humanités techniques et professionnelles',
                'profile_label' => 'Secondaire technique et professionnel',
                'cycle_label' => 'Humanités techniques et professionnelles',
                'options' => [
                    ['id' => 'commerciale_gestion', 'section' => 'Commerciale & Gestion', 'label' => 'Commerciale et Gestion', 'kind' => 'option', 'levels' => $humanities],
                    ['id' => 'mecanique_generale', 'section' => 'Technique Industrielle', 'label' => 'Mécanique Générale', 'kind' => 'option', 'levels' => $humanities],
                    ['id' => 'mecanique_automobile', 'section' => 'Technique Industrielle', 'label' => 'Mécanique Automobile', 'kind' => 'option', 'levels' => $humanities],
                    ['id' => 'electricite', 'section' => 'Technique Industrielle', 'label' => 'Électricité', 'kind' => 'option', 'levels' => $humanities],
                    ['id' => 'electronique', 'section' => 'Technique Industrielle', 'label' => 'Électronique', 'kind' => 'option', 'levels' => $humanities],
                    ['id' => 'construction', 'section' => 'Technique Industrielle', 'label' => 'Construction', 'kind' => 'option', 'levels' => $humanities],
                    ['id' => 'sociale', 'section' => 'Technique Sociale & Artistique', 'label' => 'Sociale', 'kind' => 'option', 'levels' => $humanities],
                    ['id' => 'coupe_couture', 'section' => 'Technique Sociale & Artistique', 'label' => 'Coupe et Couture', 'kind' => 'option', 'levels' => $humanities],
                    ['id' => 'hotellerie_restauration', 'section' => 'Technique Sociale & Artistique', 'label' => 'Hôtellerie et Restauration', 'kind' => 'option', 'levels' => $humanities],
                ],
                'custom_kind' => 'option',
                'custom_section' => 'Options personnalisées',
            ],
            [
                'id' => 'itm',
                'label' => 'ITM / Sciences de Santé (A2)',
                'profile_label' => 'Secondaire technique et professionnel - ITM',
                'cycle_label' => 'Humanités techniques (ITM)',
                'options' => [
                    ['id' => 'sciences_infirmieres', 'section' => 'Sciences de Santé', 'label' => 'Sciences Infirmières', 'kind' => 'filiere', 'levels' => $a2],
                    ['id' => 'accoucheuse', 'section' => 'Sciences de Santé', 'label' => 'Accoucheuse (Sage-femme)', 'kind' => 'filiere', 'levels' => $a2],
                    ['id' => 'technique_laboratoire', 'section' => 'Sciences de Santé', 'label' => 'Technique de Laboratoire', 'kind' => 'filiere', 'levels' => $a2],
                    ['id' => 'assistant_pharmacie', 'section' => 'Sciences de Santé', 'label' => 'Assistant en Pharmacie', 'kind' => 'filiere', 'levels' => $a2],
                    ['id' => 'assainissement_hygiene', 'section' => 'Sciences de Santé', 'label' => 'Assainissement / Hygiène', 'kind' => 'filiere', 'levels' => $a2],
                ],
                'custom_kind' => 'filiere',
                'custom_section' => 'Filières personnalisées',
            ],
            [
                'id' => 'professionnel_a3',
                'label' => 'Formation professionnelle / IEM (A3)',
                'profile_label' => 'Centre de formation professionnelle',
                'cycle_label' => 'Centre de formation professionnelle / IEM (A3)',
                'options' => [
                    ['id' => 'aide_soignant_iem', 'section' => 'Filières professionnelles', 'label' => 'Aide-soignant (IEM)', 'kind' => 'filiere', 'levels' => $a3],
                    ['id' => 'informatique_bureautique', 'section' => 'Filières professionnelles', 'label' => 'Informatique & Bureautique', 'kind' => 'filiere', 'levels' => $a3],
                    ['id' => 'coupe_couture_a3', 'section' => 'Filières professionnelles', 'label' => 'Coupe & Couture', 'kind' => 'filiere', 'levels' => $a3],
                    ['id' => 'mecanique_auto_a3', 'section' => 'Filières professionnelles', 'label' => 'Mécanique Auto', 'kind' => 'filiere', 'levels' => $a3],
                    ['id' => 'menuiserie', 'section' => 'Filières professionnelles', 'label' => 'Menuiserie', 'kind' => 'filiere', 'levels' => $a3],
                ],
                'custom_kind' => 'filiere',
                'custom_section' => 'Filières personnalisées',
            ],
            [
                'id' => 'superieur_lmd',
                'label' => 'Supérieur / Universitaire (LMD)',
                'profile_label' => 'Établissement d’enseignement supérieur et universitaire',
                'cycle_label' => 'Enseignement supérieur et universitaire (LMD)',
                'options' => [
                    ['id' => 'soins_infirmiers_lmd', 'section' => 'Sciences de la Santé', 'label' => 'Soins Infirmiers', 'kind' => 'option', 'levels' => ['L1', 'L2', 'L3', 'M1', 'M2']],
                    ['id' => 'sage_femme_lmd', 'section' => 'Sciences de la Santé', 'label' => 'Sage-femme', 'kind' => 'option', 'levels' => ['L1', 'L2', 'L3', 'M1', 'M2']],
                    ['id' => 'gestion_lmd', 'section' => 'Sciences Économiques & Gestion', 'label' => 'Gestion', 'kind' => 'option', 'levels' => ['L1', 'L2', 'L3', 'M1', 'M2']],
                    ['id' => 'informatique_lmd', 'section' => 'Sciences & Technologies', 'label' => 'Informatique', 'kind' => 'option', 'levels' => ['L1', 'L2', 'L3', 'M1', 'M2']],
                ],
                'custom_kind' => 'option',
                'custom_section' => 'Mentions personnalisées',
            ],
        ];
    }

    /**
     * @param  list<string>  $moduleIds
     * @param  array<string, list<string>>  $selectedOptions
     * @param  array<string, list<string>>  $customOptions
     * @return array{modules: list<string>, options: array<string, list<string>>, custom_options: array<string, list<string>>}
     */
    public function normalizeSelection(array $moduleIds, array $selectedOptions, array $customOptions): array
    {
        $catalog = collect($this->all())->keyBy('id');
        $unknownModules = array_diff($moduleIds, $catalog->keys()->all());
        if ($unknownModules !== []) {
            throw ValidationException::withMessages(['academic_modules' => ['Un module scolaire sélectionné est inconnu.']]);
        }

        $normalizedModules = array_values(array_intersect($catalog->keys()->all(), array_unique($moduleIds)));
        if ($normalizedModules === []) {
            throw ValidationException::withMessages(['academic_modules' => ['Sélectionnez au moins un module scolaire.']]);
        }

        $normalizedOptions = [];
        $normalizedCustomOptions = [];
        foreach ($normalizedModules as $moduleId) {
            $module = $catalog->get($moduleId);
            $availableOptions = collect($module['options'] ?? [])->pluck('id')->all();
            $requestedOptions = array_values(array_unique($selectedOptions[$moduleId] ?? []));
            if (array_diff($requestedOptions, $availableOptions) !== []) {
                throw ValidationException::withMessages(['academic_options' => ["Une option sélectionnée n’appartient pas au module {$module['label']}."]]);
            }

            $custom = array_values(array_unique(array_filter(array_map(
                static fn (mixed $label): string => is_string($label) ? trim($label) : '',
                $customOptions[$moduleId] ?? [],
            ))));
            if ($custom !== [] && ! isset($module['custom_kind'])) {
                throw ValidationException::withMessages(['custom_options' => ["Ce module n’accepte pas d’option personnalisée : {$module['label']}."]]);
            }
            if (isset($module['options']) && $requestedOptions === [] && $custom === []) {
                throw ValidationException::withMessages(['academic_options' => ["Choisissez au moins une option ou filière pour {$module['label']}."]]);
            }
            if (count($custom) > 30 || collect($custom)->contains(fn (string $label): bool => mb_strlen($label) > 120)) {
                throw ValidationException::withMessages(['custom_options' => ['Chaque module accepte au maximum 30 options personnalisées de 120 caractères.']]);
            }

            if (isset($module['options'])) {
                $normalizedOptions[$moduleId] = array_values(array_intersect($availableOptions, $requestedOptions));
            }
            if ($custom !== []) {
                $normalizedCustomOptions[$moduleId] = $custom;
            }
        }

        return [
            'modules' => $normalizedModules,
            'options' => $normalizedOptions,
            'custom_options' => $normalizedCustomOptions,
        ];
    }

    /** @param list<string> $moduleIds */
    public function profileLabel(array $moduleIds): string
    {
        $catalog = collect($this->all())->keyBy('id');
        $modules = collect($moduleIds)->map(fn (string $moduleId) => $catalog->get($moduleId))->filter();
        if ($modules->count() === 1) {
            return $modules->first()['profile_label'];
        }

        return 'Complexe scolaire ('.
            $modules->pluck('label')->implode(', ').
            ')';
    }

    /**
     * @param  list<string>  $moduleIds
     * @param  array<string, list<string>>  $selectedOptions
     * @param  array<string, list<string>>  $customOptions
     * @return list<array<string, mixed>>
     */
    public function templates(array $moduleIds, array $selectedOptions, array $customOptions): array
    {
        $catalog = collect($this->all())->keyBy('id');
        $templates = [];
        foreach ($moduleIds as $moduleId) {
            $module = $catalog->get($moduleId);
            if (! is_array($module)) {
                continue;
            }

            $template = ['label' => $module['cycle_label']];
            if (isset($module['levels'])) {
                $template['levels'] = $module['levels'];
            }

            if (isset($module['options'])) {
                $pickedIds = $selectedOptions[$moduleId] ?? [];
                $picked = collect($module['options'])->filter(fn (array $option): bool => in_array($option['id'], $pickedIds, true));
                $branches = [];
                foreach ($picked->groupBy('section') as $sectionLabel => $options) {
                    $branches[] = [
                        'kind' => 'section',
                        'label' => $sectionLabel,
                        'position' => count($branches),
                        'children' => $options->values()->map(fn (array $option, int $position): array => [
                            'kind' => $option['kind'],
                            'label' => $option['label'],
                            'position' => $position,
                            'levels' => $option['levels'],
                        ])->all(),
                    ];
                }

                $custom = $customOptions[$moduleId] ?? [];
                if ($custom !== []) {
                    $branches[] = [
                        'kind' => 'section',
                        'label' => $module['custom_section'],
                        'position' => count($branches),
                        'children' => collect($custom)->values()->map(fn (string $label, int $position): array => [
                            'kind' => $module['custom_kind'],
                            'label' => $label,
                            'position' => $position,
                            'levels' => $module['id'] === 'superieur_lmd'
                                ? ['L1', 'L2', 'L3', 'M1', 'M2']
                                : ($module['id'] === 'professionnel_a3' ? ['1re année', '2e année', '3e année'] : ['1re année', '2e année', '3e année', '4e année']),
                        ])->all(),
                    ];
                }

                $template['branches'] = $branches;
            }
            $templates[] = $template;
        }

        return $templates;
    }
}
