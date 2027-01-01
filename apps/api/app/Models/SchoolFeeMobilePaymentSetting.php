<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['establishment_id', 'settlement_mode', 'gateway_driver', 'merchant_credentials'])]
class SchoolFeeMobilePaymentSetting extends Model
{
    protected $hidden = ['merchant_credentials'];

    protected function casts(): array
    {
        return ['merchant_credentials' => 'encrypted:array'];
    }

    public function establishment(): BelongsTo
    {
        return $this->belongsTo(Establishment::class);
    }
}
