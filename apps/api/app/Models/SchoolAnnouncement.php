<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['establishment_id', 'author_user_id', 'title', 'body', 'audience', 'target_type', 'target_ids', 'channels', 'published_at'])]
class SchoolAnnouncement extends Model
{
    protected function casts(): array
    {
        return [
            'channels' => 'array',
            'target_ids' => 'array',
            'published_at' => 'datetime',
        ];
    }

    public function establishment(): BelongsTo
    {
        return $this->belongsTo(Establishment::class);
    }

    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'author_user_id');
    }
}
