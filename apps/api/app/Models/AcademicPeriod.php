<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['school_year_id', 'label', 'position', 'start_date', 'end_date', 'is_open', 'closed_at', 'closure_type', 'closing_notice_sent_at'])]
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
            'start_date' => 'date:Y-m-d',
            'end_date' => 'date:Y-m-d',
            'is_open' => 'boolean',
            'closed_at' => 'datetime',
            'closing_notice_sent_at' => 'datetime',
        ];
    }
}
