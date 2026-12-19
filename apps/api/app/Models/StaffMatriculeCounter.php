<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['establishment_id', 'last_number'])]
class StaffMatriculeCounter extends Model
{
    public function establishment(): BelongsTo
    {
        return $this->belongsTo(Establishment::class);
    }
}
