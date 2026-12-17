<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Http\Controllers\Controller;
use App\Models\PlatformExchangeRate;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

class PlatformExchangeRateController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json([
            'data' => PlatformExchangeRate::query()
                ->latest('effective_date')
                ->limit(30)
                ->get()
                ->map(fn (PlatformExchangeRate $rate): array => $this->payload($rate)),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'effective_date' => ['required', 'date_format:Y-m-d'],
            'cdf_per_usd' => ['required', 'numeric', 'gt:0', 'max:100000000'],
        ]);

        if ($validated['effective_date'] > now('Africa/Kinshasa')->toDateString()) {
            throw ValidationException::withMessages([
                'effective_date' => ['La date du taux ne peut pas être dans le futur.'],
            ]);
        }

        $rate = PlatformExchangeRate::query()->updateOrCreate(
            ['effective_date' => $validated['effective_date']],
            [
                'cdf_per_usd' => $validated['cdf_per_usd'],
                'recorded_by_user_id' => $request->user()->getAuthIdentifier(),
            ],
        );

        return response()->json(['data' => $this->payload($rate)], Response::HTTP_CREATED);
    }

    /** @return array<string, mixed> */
    private function payload(PlatformExchangeRate $rate): array
    {
        return [
            'id' => (string) $rate->getKey(),
            'effective_date' => $rate->effective_date->toDateString(),
            'cdf_per_usd' => $rate->cdf_per_usd,
            'recorded_by_user_id' => $rate->recorded_by_user_id === null ? null : (string) $rate->recorded_by_user_id,
        ];
    }
}
