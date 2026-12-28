<?php

namespace App\Models;

use Database\Factories\ClassroomFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

#[Fillable([
    'establishment_id', 'school_year_id', 'academic_structure_node_id', 'name', 'division', 'class_teacher_id', 'capacity',
])]
class Classroom extends Model
{
    /** @use HasFactory<ClassroomFactory> */
    use HasFactory;

    public function establishment(): BelongsTo
    {
        return $this->belongsTo(Establishment::class);
    }

    public function schoolYear(): BelongsTo
    {
        return $this->belongsTo(SchoolYear::class);
    }

    public function academicStructureNode(): BelongsTo
    {
        return $this->belongsTo(AcademicStructureNode::class);
    }

    public function classTeacher(): BelongsTo
    {
        return $this->belongsTo(StaffMember::class, 'class_teacher_id');
    }

    public function studentEnrollments(): HasMany
    {
        return $this->hasMany(StudentEnrollment::class);
    }

    public function academicEvaluations(): HasMany
    {
        return $this->hasMany(AcademicEvaluation::class);
    }

    public function getFullNameAttribute(): string
    {
        $path = $this->academicStructurePath();
        $level = collect($path)->first(fn (AcademicStructureNode $node): bool => $node->kind === 'niveau');

        if (! $level instanceof AcademicStructureNode) {
            return trim($this->name.($this->effectiveDivision() === null ? '' : ' '.$this->effectiveDivision()));
        }

        $labels = collect($path)->pluck('label')->implode(' ');
        $normalized = Str::of($labels)->ascii()->lower()->toString();
        $ordinal = $this->normalizedOrdinal($level->label);
        $option = collect($path)->reverse()->first(fn (AcademicStructureNode $node): bool => in_array($node->kind, ['option', 'filiere'], true));
        $section = collect($path)->reverse()->first(fn (AcademicStructureNode $node): bool => $node->kind === 'section');
        $specialization = $this->displaySpecializationLabel($option?->label ?? $section?->label);

        if (str_contains($normalized, 'maternell')) {
            $fullName = $ordinal.' Maternelle';
        } elseif (str_contains($normalized, 'primaire')) {
            $fullName = $ordinal.' Primaire';
        } elseif (str_contains($normalized, 'cteb') || str_contains($normalized, 'education de base')) {
            $fullName = $ordinal.' CTEB';
        } elseif (str_contains($normalized, 'itm') || str_contains($normalized, 'institut technique medical')
            || (str_contains($normalized, 'technique') && (str_contains($normalized, 'sante') || str_contains($normalized, 'a2')))) {
            $fullName = $ordinal.' A2'.($specialization === null ? '' : ' '.$specialization);
        } elseif (str_contains($normalized, 'humanit')) {
            $fullName = $ordinal.' H'.($specialization === null ? '' : ' '.$specialization);
        } else {
            $fullName = $ordinal;
            if ($specialization !== null) {
                $fullName .= ' '.$specialization;
            }
        }

        $division = $this->effectiveDivision();

        return trim($fullName.($division === null ? '' : ' '.$division));
    }

    public function getGroupLabelAttribute(): string
    {
        $path = $this->academicStructurePath();
        $labels = collect($path)->pluck('label')->implode(' ');
        $normalized = Str::of($labels)->ascii()->lower()->toString();
        $cycle = collect($path)->first(fn (AcademicStructureNode $node): bool => $node->kind === 'cycle');
        $specialization = collect($path)->reverse()->first(fn (AcademicStructureNode $node): bool => in_array($node->kind, ['option', 'filiere'], true))
            ?? collect($path)->reverse()->first(fn (AcademicStructureNode $node): bool => $node->kind === 'section');

        if (str_contains($normalized, 'cteb') || str_contains($normalized, 'education de base')) {
            return 'CTEB';
        }

        if (str_contains($normalized, 'itm') || str_contains($normalized, 'institut technique medical')
            || (str_contains($normalized, 'technique') && (str_contains($normalized, 'sante') || str_contains($normalized, 'a2')))) {
            return 'Humanités techniques'.($specialization === null ? ' (ITM)' : ' - '.$specialization->label);
        }

        if (str_contains($normalized, 'humanit')) {
            return 'Humanités'.($specialization === null ? '' : ' - '.$specialization->label);
        }

        return $cycle?->label ?? 'Autres classes';
    }

    public function getPedagogicalSortKeyAttribute(): string
    {
        $positions = collect($this->academicStructurePath())
            ->map(fn (AcademicStructureNode $node): string => sprintf('%05d', (int) $node->position))
            ->implode('.');

        return $positions.'.'.mb_strtolower((string) $this->effectiveDivision()).'.'.mb_strtolower($this->full_name);
    }

    /** @return list<AcademicStructureNode> */
    private function academicStructurePath(): array
    {
        $node = $this->relationLoaded('academicStructureNode')
            ? $this->getRelation('academicStructureNode')
            : $this->academicStructureNode()->first();
        $path = [];
        $visited = [];

        for ($depth = 0; $node instanceof AcademicStructureNode && $depth < 12; $depth++) {
            if (isset($visited[$node->getKey()])) {
                break;
            }

            $visited[$node->getKey()] = true;
            $path[] = $node;
            $node = $node->relationLoaded('parent') ? $node->getRelation('parent') : $node->parent()->first();
        }

        return array_reverse($path);
    }

    private function normalizedOrdinal(string $label): string
    {
        $clean = trim((string) preg_replace('/\s+(?:annee|a2|h)(?:\s+.*)?$/iu', '', Str::ascii($label)));
        $normalized = Str::lower($clean);
        $ordinals = [
            '1ere' => '1re', '1er' => '1re', 'premiere' => '1re', 'premier' => '1re', '2eme' => '2e', '2ieme' => '2e',
            'deuxieme' => '2e', 'seconde' => '2e', 'second' => '2e', '3eme' => '3e', '3ieme' => '3e',
            'troisieme' => '3e', 'quatrieme' => '4e', 'cinquieme' => '5e', 'sixieme' => '6e',
            'septieme' => '7e', 'huitieme' => '8e',
        ];

        return $ordinals[$normalized] ?? $clean;
    }

    private function displaySpecializationLabel(?string $label): ?string
    {
        if ($label === null) {
            return null;
        }

        $normalized = Str::of($label)
            ->ascii()
            ->lower()
            ->replaceMatches('/[^a-z0-9]+/', ' ')
            ->squish()
            ->toString();

        return match ($normalized) {
            'commerciale et gestion' => 'Commerciale',
            'sciences infirmieres' => 'Infirmière',
            'accoucheuse sage femme' => 'Sage-femme',
            'technique de laboratoire' => 'Laboratoire',
            'assistant en pharmacie' => 'Pharmacie',
            'assainissement hygiene' => 'Hygiène',
            default => $label,
        };
    }

    private function effectiveDivision(): ?string
    {
        if ($this->division !== null && trim($this->division) !== '') {
            $division = trim($this->division);

            return mb_strlen($division) === 1 ? mb_strtoupper($division) : $division;
        }

        return preg_match('/(?:^|\s)([A-Z])$/iu', trim($this->name), $matches) === 1 ? mb_strtoupper($matches[1]) : null;
    }

    protected function casts(): array
    {
        return [
            'capacity' => 'integer',
        ];
    }
}
