<?php

namespace App\Models;

use Database\Factories\StaffPresenceFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'establishment_id', 'staff_member_id', 'date', 'arrival', 'departure', 'status', 'justification',
    'reason', 'method', 'recorded_by_user_id', 'recorded_at',
])]
class StaffPresence extends Model
{
    public const STATUSES = ['present', 'retard', 'absent', 'permission', 'conge'];

    public const JUSTIFICATION_STATUSES = ['aucune', 'en_attente', 'acceptee', 'rejetee'];

    public const METHODS = ['manuel', 'pointage', 'qr', 'nfc'];

    /** @use HasFactory<StaffPresenceFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return ['recorded_at' => 'datetime'];
    }

    public function establishment(): BelongsTo
    {
        return $this->belongsTo(Establishment::class);
    }

    public function staffMember(): BelongsTo
    {
        return $this->belongsTo(StaffMember::class);
    }

    public function recordedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by_user_id');
    }
}
