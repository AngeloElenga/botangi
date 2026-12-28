<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable([
    'establishment_id', 'school_year_id', 'classroom_id', 'academic_course_id', 'academic_period_id',
    'created_by_user_id', 'validated_by_user_id', 'type_label', 'label', 'max_score', 'assessment_date',
    'status', 'validated_at',
])]
class AcademicEvaluation extends Model
{
    public const STATUS_DRAFT = 'brouillon';

    public const STATUS_VALIDATED = 'validee';

    public function establishment(): BelongsTo
    {
        return $this->belongsTo(Establishment::class);
    }

    public function schoolYear(): BelongsTo
    {
        return $this->belongsTo(SchoolYear::class);
    }

    public function classroom(): BelongsTo
    {
        return $this->belongsTo(Classroom::class);
    }

    public function academicCourse(): BelongsTo
    {
        return $this->belongsTo(AcademicCourse::class);
    }

    public function academicPeriod(): BelongsTo
    {
        return $this->belongsTo(AcademicPeriod::class);
    }

    public function grades(): HasMany
    {
        return $this->hasMany(AcademicGrade::class);
    }

    protected function casts(): array
    {
        return [
            'assessment_date' => 'date:Y-m-d',
            'max_score' => 'decimal:2',
            'validated_at' => 'datetime',
        ];
    }
}
