<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['establishment_id', 'code', 'name', 'monthly_budget_usd', 'monthly_budget_cdf', 'is_active'])]
class ExpenseCategory extends Model
{
    private const STANDARD_CATEGORIES = [
        ['code' => 'fournitures', 'name' => 'Fournitures et matériel'],
        ['code' => 'eau_electricite', 'name' => 'Eau et électricité'],
        ['code' => 'entretien', 'name' => 'Entretien et réparations'],
        ['code' => 'salaires', 'name' => 'Salaires et primes'],
        ['code' => 'transport', 'name' => 'Transport et déplacements'],
        ['code' => 'communication', 'name' => 'Communication'],
        ['code' => 'loyer', 'name' => 'Loyer'],
        ['code' => 'autre', 'name' => 'Autre'],
    ];

    public static function ensureStandardFor(Establishment $establishment): void
    {
        foreach (self::STANDARD_CATEGORIES as $category) {
            $establishment->expenseCategories()->firstOrCreate(
                ['code' => $category['code']],
                ['name' => $category['name'], 'is_active' => true],
            );
        }
    }

    protected function casts(): array
    {
        return [
            'monthly_budget_usd' => 'decimal:2',
            'monthly_budget_cdf' => 'decimal:2',
            'is_active' => 'boolean',
        ];
    }

    public function establishment(): BelongsTo
    {
        return $this->belongsTo(Establishment::class);
    }

    public function expenses(): HasMany
    {
        return $this->hasMany(Expense::class);
    }
}
