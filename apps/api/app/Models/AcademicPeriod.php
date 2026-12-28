<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['school_year_id', 'parent_id', 'type', 'is_active', 'label', 'position', 'start_date', 'end_date', 'is_open', 'closed_at', 'closure_type', 'closing_notice_sent_at'])]
class AcademicPeriod extends Model
{
    public const TYPES = ['SEMESTRE', 'PERIODE', 'EXAMEN', 'TRIMESTRE'];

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
        return $this->hasMany(self::class, 'parent_id')->orderBy('position')->orderBy('id');
    }

    public function academicEvaluations(): HasMany
    {
        return $this->hasMany(AcademicEvaluation::class);
    }

    protected function casts(): array
    {
        return [
            'position' => 'integer',
            'parent_id' => 'integer',
            'is_active' => 'boolean',
            'start_date' => 'date:Y-m-d',
            'end_date' => 'date:Y-m-d',
            'is_open' => 'boolean',
            'closed_at' => 'datetime',
            'closing_notice_sent_at' => 'datetime',
        ];
    }
}
