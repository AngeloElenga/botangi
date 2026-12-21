<?php

namespace App\Services;

use App\Models\AcademicPeriod;
use App\Models\SchoolYear;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class AcademicPeriodCalendarGenerator
{
    /** @return array{created_count: int, archived_count: int} */
    public function generate(SchoolYear $schoolYear, string $regime): array
    {
        if (! in_array($regime, ['semestriel', 'trimestriel'], true)) {
            throw ValidationException::withMessages([
                'regime' => ['Choisissez le régime semestriel ou trimestriel.'],
            ]);
        }

        return DB::transaction(function () use ($regime, $schoolYear): array {
            $year = SchoolYear::query()->whereKey($schoolYear->getKey())->lockForUpdate()->firstOrFail();
            $archivedCount = 0;

            if ($year->academic_regime !== $regime) {
                $archivedCount = $year->academicPeriods()
                    ->where('is_active', true)
                    ->update([
                        'is_active' => false,
                        'is_open' => false,
                        'closed_at' => now(),
                        'closure_type' => 'remplacee',
                    ]);
                $year->update(['academic_regime' => $regime]);
            }

            $createdCount = 0;
            $nextPosition = (int) $year->academicPeriods()->max('position') + 1;
            if ($regime === 'semestriel') {
                $firstSemester = $this->ensurePeriod($year, null, 'SEMESTRE', '1er Semestre', $nextPosition);
                $createdCount += (int) $firstSemester['created'];
                $nextPosition += (int) $firstSemester['created'];
                foreach ([
                    ['PERIODE', '1re Période (P1)'],
                    ['PERIODE', '2e Période (P2)'],
                    ['EXAMEN', 'Examen du 1er Semestre (Ex1)'],
                ] as [$type, $label]) {
                    $created = $this->ensurePeriod($year, (int) $firstSemester['period']->getKey(), $type, $label, $nextPosition);
                    $createdCount += (int) $created['created'];
                    $nextPosition += (int) $created['created'];
                }

                $secondSemester = $this->ensurePeriod($year, null, 'SEMESTRE', '2e Semestre', $nextPosition);
                $createdCount += (int) $secondSemester['created'];
                $nextPosition += (int) $secondSemester['created'];
                foreach ([
                    ['PERIODE', '3e Période (P3)'],
                    ['PERIODE', '4e Période (P4)'],
                    ['EXAMEN', 'Examen du 2e Semestre (Ex2)'],
                ] as [$type, $label]) {
                    $created = $this->ensurePeriod($year, (int) $secondSemester['period']->getKey(), $type, $label, $nextPosition);
                    $createdCount += (int) $created['created'];
                    $nextPosition += (int) $created['created'];
                }
            } else {
                foreach (['1er Trimestre (T1)', '2e Trimestre (T2)', '3e Trimestre (T3)'] as $label) {
                    $created = $this->ensurePeriod($year, null, 'TRIMESTRE', $label, $nextPosition);
                    $createdCount += (int) $created['created'];
                    $nextPosition += (int) $created['created'];
                }
            }

            return ['created_count' => $createdCount, 'archived_count' => $archivedCount];
        }, 3);
    }

    /** @return array{period: AcademicPeriod, created: bool} */
    private function ensurePeriod(
        SchoolYear $schoolYear,
        ?int $parentId,
        string $type,
        string $label,
        int $position,
    ): array {
        $period = $schoolYear->academicPeriods()
            ->where('label', $label)
            ->first();

        if (! $period instanceof AcademicPeriod) {
            $scheduleKey = $this->scheduleKey($type, $label);
            if ($scheduleKey !== null) {
                $period = $schoolYear->academicPeriods()
                    ->where('is_active', true)
                    ->get()
                    ->first(fn (AcademicPeriod $existing): bool => $this->scheduleKey($existing->type, $existing->label) === $scheduleKey);
            }
        }

        if ($period instanceof AcademicPeriod) {
            $period->update([
                'parent_id' => $parentId,
                'type' => $type,
                'is_active' => true,
                'label' => $label,
            ]);

            return ['period' => $period, 'created' => false];
        }

        return [
            'period' => $schoolYear->academicPeriods()->create([
                'parent_id' => $parentId,
                'type' => $type,
                'label' => $label,
                'position' => $position,
                'is_open' => true,
                'is_active' => true,
            ]),
            'created' => true,
        ];
    }

    private function scheduleKey(string $type, string $label): ?string
    {
        $normalized = Str::ascii(mb_strtolower($label));
        $normalized = (string) preg_replace('/[^a-z0-9]+/u', ' ', $normalized);
        $kind = str_contains($normalized, 'exam') ? 'EXAMEN' : $type;
        $number = $this->periodNumber($normalized);

        if ($number === null) {
            return null;
        }

        if ($kind === 'SEMESTRE' && $number <= 2) {
            return 'semester-'.$number;
        }

        if ($kind === 'EXAMEN' && $number <= 2) {
            return 'exam-'.$number;
        }

        if ($kind === 'TRIMESTRE' && $number <= 3) {
            return 'trimester-'.$number;
        }

        if ($kind === 'PERIODE' && $number <= 4) {
            return 'period-'.$number;
        }

        return null;
    }

    private function periodNumber(string $normalizedLabel): ?int
    {
        if (preg_match('/(?:^|\s)(?:p|ex|t|s)\s*([1-4])(?:er|re|e|eme)?(?:\s|$)/', $normalizedLabel, $matches) === 1) {
            return (int) $matches[1];
        }

        if (preg_match('/(?:^|\s)([1-4])(?:er|re|e|eme)?(?:\s|$)/', $normalizedLabel, $matches) === 1) {
            return (int) $matches[1];
        }

        foreach ([
            1 => ['premier', 'premiere', 'first'],
            2 => ['deuxieme', 'seconde', 'second', 'secondly'],
            3 => ['troisieme', 'third'],
            4 => ['quatrieme', 'fourth'],
        ] as $number => $words) {
            foreach ($words as $word) {
                if (preg_match('/(?:^|\s)'.$word.'(?:\s|$)/', $normalizedLabel) === 1) {
                    return $number;
                }
            }
        }

        return null;
    }
}
