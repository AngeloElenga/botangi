<?php

namespace App\Models;

use Database\Factories\AcademicCourseFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['academic_structure_node_id', 'code', 'label', 'activity_type', 'is_active'])]
class AcademicCourse extends Model
{
    /** @use HasFactory<AcademicCourseFactory> */
    use HasFactory;

    /** @return array<string, string> */
    protected function casts(): array
    {
        return ['is_active' => 'boolean'];
    }

    public function academicStructureNode(): BelongsTo
    {
        return $this->belongsTo(AcademicStructureNode::class);
    }

    public function academicEvaluations(): HasMany
    {
        return $this->hasMany(AcademicEvaluation::class);
    }
}
