<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['school_year_id', 'label', 'position', 'is_open'])]
class AcademicPeriod extends Model
{
    public function schoolYear(): BelongsTo
    {
        return $this->belongsTo(SchoolYear::class);
    }

    protected function casts(): array
    {
        return [
            'position' => 'integer',
            'is_open' => 'boolean',
        ];
    }
}
