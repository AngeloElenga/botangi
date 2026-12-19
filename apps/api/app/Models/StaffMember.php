<?php

namespace App\Models;

use Database\Factories\StaffMemberFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable([
    'establishment_id', 'staff_function_id', 'matricule', 'registration_key', 'registration_fingerprint',
    'last_name', 'first_name', 'gender', 'phone', 'email', 'status', 'scheduled_start', 'scheduled_end', 'hired_at',
])]
class StaffMember extends Model
{
    /** @use HasFactory<StaffMemberFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return ['hired_at' => 'date'];
    }

    public function establishment(): BelongsTo
    {
        return $this->belongsTo(Establishment::class);
    }

    public function staffFunction(): BelongsTo
    {
        return $this->belongsTo(StaffFunction::class, 'staff_function_id');
    }

    public function presences(): HasMany
    {
        return $this->hasMany(StaffPresence::class);
    }
}
