<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Commune extends Model
{
    protected $fillable = ['city_id', 'name', 'slug', 'district', 'latitude', 'longitude'];

    public function city(): BelongsTo
    {
        return $this->belongsTo(City::class);
    }

    public function quartiers(): HasMany
    {
        return $this->hasMany(Quartier::class)->orderBy('name');
    }
}
