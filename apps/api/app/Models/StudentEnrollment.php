<?php

namespace App\Models;

use Database\Factories\StudentEnrollmentFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['establishment_id', 'student_id', 'school_year_id', 'classroom_id', 'type', 'is_current', 'parent_is_staff', 'enrolled_at', 'note'])]
class StudentEnrollment extends Model
{
    /** @use HasFactory<StudentEnrollmentFactory> */
    use HasFactory;

    public function establishment(): BelongsTo
    {
        return $this->belongsTo(Establishment::class);
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(Student::class);
    }

    public function schoolYear(): BelongsTo
    {
        return $this->belongsTo(SchoolYear::class);
    }

    public function classroom(): BelongsTo
    {
        return $this->belongsTo(Classroom::class);
    }

    public function derogations(): HasMany
    {
        return $this->hasMany(Derogation::class, 'student_enrollment_id');
    }

    public function schoolFeeMobileTransactions(): HasMany
    {
        return $this->hasMany(SchoolFeeMobileTransaction::class, 'student_enrollment_id');
    }

    protected function casts(): array
    {
        return [
            'is_current' => 'boolean',
            'parent_is_staff' => 'boolean',
            'enrolled_at' => 'date',
        ];
    }
}
