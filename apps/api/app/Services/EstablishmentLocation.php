<?php

namespace App\Services;

use Illuminate\Database\Query\Builder;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class EstablishmentLocation
{
    public const FILLABLE = [
        'province_id', 'city_id', 'commune_id', 'quartier_id', 'locality', 'commune_name', 'quartier_name', 'address',
    ];

    public static function rules(Request $request): array
    {
        $provinceId = $request->input('province_id');
        $cityId = $request->input('city_id');
        $communeId = $request->input('commune_id');

        return [
            'province_id' => ['nullable', 'integer', 'exists:provinces,id'],
            'city_id' => [
                'nullable', 'integer',
                Rule::exists('cities', 'id')->where(fn (Builder $query) => $query->where('province_id', $provinceId)),
            ],
            'commune_id' => [
                'nullable', 'integer',
                Rule::exists('communes', 'id')->where(fn (Builder $query) => $query->where('city_id', $cityId)),
            ],
            'quartier_id' => [
                'nullable', 'integer',
                Rule::exists('quartiers', 'id')->where(fn (Builder $query) => $query->where('commune_id', $communeId)),
            ],
            'locality' => ['nullable', 'string', 'max:150', 'prohibited_with:city_id'],
            'commune_name' => ['nullable', 'string', 'max:150', 'prohibited_with:commune_id'],
            'quartier_name' => ['nullable', 'string', 'max:150', 'prohibited_with:quartier_id'],
            'address' => ['nullable', 'string', 'max:255'],
        ];
    }

    public static function values(array $validated): array
    {
        return array_intersect_key($validated, array_flip(self::FILLABLE));
    }
}
