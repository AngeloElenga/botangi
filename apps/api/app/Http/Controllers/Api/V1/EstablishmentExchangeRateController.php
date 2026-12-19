<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Establishment;
use App\Models\EstablishmentExchangeRate;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

class EstablishmentExchangeRateController extends Controller
{
    public function index(Establishment $establishment): JsonResponse
    {
        return response()->json([
            'data' => $establishment->exchangeRates()
                ->with('recordedBy')
                ->orderByDesc('effective_date')
                ->limit(30)
                ->get()
                ->map(fn (EstablishmentExchangeRate $rate): array => $this->payload($rate)),
        ]);
    }

    public function store(Request $request, Establishment $establishment): JsonResponse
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

        [$rate, $created] = DB::transaction(function () use ($establishment, $request, $validated): array {
            Establishment::query()->whereKey($establishment->getKey())->lockForUpdate()->firstOrFail();

            $rate = $establishment->exchangeRates()
                ->where('effective_date', $validated['effective_date'])
                ->lockForUpdate()
                ->first();
            $created = $rate === null;
            $rate ??= new EstablishmentExchangeRate;
            $rate->fill([
                'effective_date' => $validated['effective_date'],
                'cdf_per_usd' => $validated['cdf_per_usd'],
                'recorded_by_user_id' => $request->user()?->getAuthIdentifier(),
            ]);
            $establishment->exchangeRates()->save($rate);

            return [$rate->load('recordedBy'), $created];
        });

        return response()->json(
            ['data' => $this->payload($rate)],
            $created ? Response::HTTP_CREATED : Response::HTTP_OK,
        );
    }

    /**
     * @return array<string, mixed>
     */
    private function payload(EstablishmentExchangeRate $rate): array
    {
        return [
            'id' => (string) $rate->getKey(),
            'establishment_id' => (string) $rate->establishment_id,
            'effective_date' => (string) $rate->effective_date,
            'cdf_per_usd' => $rate->cdf_per_usd,
            'recorded_by' => $rate->recordedBy?->name ?? '',
        ];
    }
}
