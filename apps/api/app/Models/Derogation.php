<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['establishment_id', 'school_year_id', 'student_enrollment_id', 'requester_user_id', 'request_channel', 'subject', 'reason', 'attachment_path', 'promised_payment_date', 'approved_expiry_date', 'status', 'reviewed_by_user_id', 'reviewed_at', 'decision_comment'])]
class Derogation extends Model
{
    public const STATUSES = ['EN_ATTENTE', 'APPROUVEE', 'REFUSEE', 'EXPIREE', 'HONOREE'];

    public const CHANNELS = ['APP_PARENT', 'GUICHET_PHYSIQUE', 'COURRIER_PAPIER', 'TELEPHONE'];

    public const SUBJECTS = ['ACCES_COURS', 'ACCES_EXAMENS', 'CONSULTATION_BULLETIN', 'GLOBAL'];

    protected function casts(): array
    {
        return [
            'promised_payment_date' => 'date',
            'approved_expiry_date' => 'date',
            'reviewed_at' => 'datetime',
        ];
    }

    public function establishment(): BelongsTo
    {
        return $this->belongsTo(Establishment::class);
    }

    public function schoolYear(): BelongsTo
    {
        return $this->belongsTo(SchoolYear::class);
    }

    public function enrollment(): BelongsTo
    {
        return $this->belongsTo(StudentEnrollment::class, 'student_enrollment_id');
    }

    public function requester(): BelongsTo
    {
        return $this->belongsTo(User::class, 'requester_user_id');
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by_user_id');
    }
}
