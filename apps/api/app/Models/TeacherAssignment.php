<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable([
    'establishment_id', 'school_year_id', 'classroom_id', 'academic_course_id', 'staff_member_id',
    'day_of_week', 'start_time', 'end_time', 'is_active',
])]
class TeacherAssignment extends Model
{
    protected function casts(): array
    {
        return ['day_of_week' => 'integer', 'is_active' => 'boolean'];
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

    public function academicCourse(): BelongsTo
    {
        return $this->belongsTo(AcademicCourse::class);
    }

    public function staffMember(): BelongsTo
    {
        return $this->belongsTo(StaffMember::class);
    }

    public function courseAttendances(): HasMany
    {
        return $this->hasMany(TeacherCourseAttendance::class);
    }
}
