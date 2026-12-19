<?php

namespace App\Models;

use Database\Factories\StudentAttendanceFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'establishment_id', 'school_year_id', 'classroom_id', 'student_id', 'session_id', 'date', 'status',
    'justification', 'reason', 'attachment_path', 'recorded_by_user_id', 'recorded_at',
])]
class StudentAttendance extends Model
{
    public const STATUSES = ['present', 'absent', 'retard', 'depart_anticipe'];

    public const JUSTIFICATION_STATUSES = ['aucune', 'en_attente', 'acceptee', 'rejetee'];

    /** @use HasFactory<StudentAttendanceFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return ['recorded_at' => 'datetime'];
    }

    public function establishment(): BelongsTo
    {
        return $this->belongsTo(Establishment::class);
    }

    public function schoolYear(): BelongsTo
    {
        return $this->belongsTo(SchoolYear::class);
    }

    public function classroom(): BelongsTo
    {
        return $this->belongsTo(Classroom::class);
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(Student::class);
    }

    public function recordedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by_user_id');
    }
}
