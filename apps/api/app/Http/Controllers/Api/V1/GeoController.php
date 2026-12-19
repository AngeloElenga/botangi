<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\City;
use App\Models\Commune;
use App\Models\Province;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class GeoController extends Controller
{
    public function provinces(): JsonResponse
    {
        return response()->json(['data' => Province::query()->orderBy('name')->get(['id', 'name', 'slug'])]);
    }

    public function cities(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'province_id' => ['required', 'integer', 'exists:provinces,id'],
        ]);

        $cities = City::query()
            ->where('province_id', $validated['province_id'])
            ->orderByDesc('is_capital')
            ->orderBy('name')
            ->get(['id', 'province_id', 'name', 'kind', 'is_capital']);

        return response()->json(['data' => $cities]);
    }

    public function communes(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'city_id' => ['required', 'integer', 'exists:cities,id'],
        ]);

        $communes = Commune::query()
            ->where('city_id', $validated['city_id'])
            ->orderBy('name')
            ->get(['id', 'city_id', 'name', 'district']);

        return response()->json(['data' => $communes]);
    }

    public function quartiers(Commune $commune): JsonResponse
    {
        return response()->json([
            'data' => $commune->quartiers()->get(['id', 'commune_id', 'name']),
        ]);
    }
}
