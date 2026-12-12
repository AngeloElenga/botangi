<?php

namespace App\Models;

use Database\Factories\StudentStatusChangeFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['establishment_id', 'student_id', 'changed_by_user_id', 'previous_status', 'new_status', 'reason', 'changed_at'])]
class StudentStatusChange extends Model
{
    /** @use HasFactory<StudentStatusChangeFactory> */
    use HasFactory;

    public function establishment(): BelongsTo
    {
        return $this->belongsTo(Establishment::class);
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(Student::class);
    }

    public function changedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'changed_by_user_id');
    }

    protected function casts(): array
    {
        return [
            'changed_at' => 'datetime',
        ];
    }
}
