<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['academic_grading_scheme_id', 'academic_period_id', 'coefficient'])]
class AcademicGradingPeriodCoefficient extends Model
{
    public function gradingScheme(): BelongsTo
    {
        return $this->belongsTo(AcademicGradingScheme::class, 'academic_grading_scheme_id');
    }

    public function academicPeriod(): BelongsTo
    {
        return $this->belongsTo(AcademicPeriod::class);
    }

    protected function casts(): array
    {
        return ['coefficient' => 'decimal:2'];
    }
}
