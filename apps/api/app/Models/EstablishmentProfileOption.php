<?php

namespace App\Models;

use Database\Factories\EstablishmentProfileOptionFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['organization_id', 'field', 'label', 'is_active'])]
class EstablishmentProfileOption extends Model
{
    public const SCHOOL_TYPE = 'school_type';

    public const ADMINISTRATIVE_STATUS = 'administrative_status';

    public const FIELDS = [self::SCHOOL_TYPE, self::ADMINISTRATIVE_STATUS];

    /** @use HasFactory<EstablishmentProfileOptionFactory> */
    use HasFactory;

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
        ];
    }
}
