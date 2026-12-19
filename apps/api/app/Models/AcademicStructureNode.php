<?php

namespace App\Models;

use Database\Factories\AcademicStructureNodeFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['school_year_id', 'parent_id', 'kind', 'label', 'position', 'is_active'])]
class AcademicStructureNode extends Model
{
    public const KINDS = ['cycle', 'niveau', 'section', 'option', 'filiere'];

    /** @use HasFactory<AcademicStructureNodeFactory> */
    use HasFactory;

    public function schoolYear(): BelongsTo
    {
        return $this->belongsTo(SchoolYear::class);
    }

    public function parent(): BelongsTo
    {
        return $this->belongsTo(self::class, 'parent_id');
    }

    public function children(): HasMany
    {
        return $this->hasMany(self::class, 'parent_id');
    }

    public function classrooms(): HasMany
    {
        return $this->hasMany(Classroom::class);
    }

    public function academicCourses(): HasMany
    {
        return $this->hasMany(AcademicCourse::class);
    }

    protected function casts(): array
    {
        return [
            'position' => 'integer',
            'is_active' => 'boolean',
        ];
    }
}
