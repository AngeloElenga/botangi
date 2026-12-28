<?php

namespace App\Models;

use Database\Factories\EstablishmentProfileFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['establishment_id', 'school_type', 'administrative_status', 'management_network', 'academic_modules', 'academic_options', 'custom_academic_options', 'valid_from', 'valid_until'])]
class EstablishmentProfile extends Model
{
    public const STATUS_PUBLIC_CONVENTIONNE = 'Public - Conventionné';

    /** @var array<string, string> */
    public const MANAGEMENT_NETWORKS = [
        'ENC' => 'Écoles Non Conventionnées / Officielles',
        'ECC' => 'Écoles Conventionnées Catholiques',
        'ECP' => 'Écoles Conventionnées Protestantes',
        'ECK' => 'Écoles Conventionnées Kimbanguistes',
        'ECI' => 'Écoles Conventionnées Islamiques',
        'ECS' => 'Écoles Conventionnées Salutistes — Armée du Salut',
        'ECF' => 'Écoles Conventionnées de la Fraternité',
        'EPA' => 'Écoles Privées Agréées',
    ];

    /** @use HasFactory<EstablishmentProfileFactory> */
    use HasFactory;

    public function establishment(): BelongsTo
    {
        return $this->belongsTo(Establishment::class);
    }

    protected function casts(): array
    {
        return [
            'academic_modules' => 'array',
            'academic_options' => 'array',
            'custom_academic_options' => 'array',
            'valid_from' => 'date',
            'valid_until' => 'date',
        ];
    }
}
