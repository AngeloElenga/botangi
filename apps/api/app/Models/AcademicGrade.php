<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['academic_evaluation_id', 'student_id', 'recorded_by_user_id', 'score'])]
class AcademicGrade extends Model
{
    public function academicEvaluation(): BelongsTo
    {
        return $this->belongsTo(AcademicEvaluation::class);
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(Student::class);
    }

    protected function casts(): array
    {
        return ['score' => 'decimal:2'];
    }
}
