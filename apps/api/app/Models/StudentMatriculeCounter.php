<?php

namespace App\Models;

use Database\Factories\StudentMatriculeCounterFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['establishment_id', 'entry_year', 'last_number'])]
class StudentMatriculeCounter extends Model
{
    /** @use HasFactory<StudentMatriculeCounterFactory> */
    use HasFactory;

    public function establishment(): BelongsTo
    {
        return $this->belongsTo(Establishment::class);
    }

    protected function casts(): array
    {
        return [
            'entry_year' => 'integer',
            'last_number' => 'integer',
        ];
    }
}
