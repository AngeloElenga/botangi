<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable([
    'establishment_id', 'school_year_id', 'version', 'scale_maximum', 'pass_mark',
    'source_reference', 'is_active', 'created_by_user_id',
])]
class AcademicGradingScheme extends Model
{
    public function establishment(): BelongsTo
    {
        return $this->belongsTo(Establishment::class);
    }

    public function schoolYear(): BelongsTo
    {
        return $this->belongsTo(SchoolYear::class);
    }

    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by_user_id');
    }

    public function periodCoefficients(): HasMany
    {
        return $this->hasMany(AcademicGradingPeriodCoefficient::class)
            ->orderBy('academic_period_id');
    }

    protected function casts(): array
    {
        return [
            'version' => 'integer',
            'scale_maximum' => 'decimal:2',
            'pass_mark' => 'decimal:2',
            'is_active' => 'boolean',
        ];
    }
}
