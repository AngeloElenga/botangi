<?php

namespace App\Http\Resources\Api\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AcademicEvaluationResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => (string) $this->id,
            'establishment_id' => (string) $this->establishment_id,
            'school_year_id' => (string) $this->school_year_id,
            'classroom_id' => (string) $this->classroom_id,
            'class_name' => $this->classroom?->full_name ?? '',
            'academic_course_id' => (string) $this->academic_course_id,
            'subject_name' => $this->academicCourse?->label ?? '',
            'academic_period_id' => (string) $this->academic_period_id,
            'period_label' => $this->academicPeriod?->label ?? '',
            'type_label' => $this->type_label,
            'label' => $this->label,
            'max_score' => (float) $this->max_score,
            'assessment_date' => $this->assessment_date->format('Y-m-d'),
            'status' => $this->status,
            'graded_count' => (int) ($this->graded_count ?? 0),
            'student_count' => (int) ($this->student_count ?? 0),
            'average_score' => $this->average_score === null ? null : (float) $this->average_score,
            'validated_at' => $this->validated_at?->toISOString(),
        ];
    }
}
