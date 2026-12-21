<?php

namespace App\Models;

use Database\Factories\SchoolFeeTargetFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['school_fee_id', 'target_type', 'target_id'])]
class SchoolFeeTarget extends Model
{
    /** @use HasFactory<SchoolFeeTargetFactory> */
    use HasFactory;

    public function schoolFee(): BelongsTo
    {
        return $this->belongsTo(SchoolFee::class);
    }

    public function classroom(): BelongsTo
    {
        return $this->belongsTo(Classroom::class, 'target_id');
    }
}
