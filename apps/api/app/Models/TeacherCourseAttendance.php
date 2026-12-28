<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['establishment_id', 'teacher_assignment_id', 'date', 'status', 'recorded_by_user_id'])]
class TeacherCourseAttendance extends Model
{
    public const STATUSES = ['tenue', 'retard', 'absent', 'non_renseignee'];

    protected function casts(): array
    {
        return ['date' => 'date'];
    }

    public function assignment(): BelongsTo
    {
        return $this->belongsTo(TeacherAssignment::class, 'teacher_assignment_id');
    }

    public function establishment(): BelongsTo
    {
        return $this->belongsTo(Establishment::class);
    }

    public function recordedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by_user_id');
    }
}
