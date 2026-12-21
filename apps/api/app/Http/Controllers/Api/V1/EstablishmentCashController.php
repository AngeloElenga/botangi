<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Cashbox;
use App\Models\CashMovement;
use App\Models\Establishment;
use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

class EstablishmentCashController extends Controller
{
    public function index(Establishment $establishment): JsonResponse
    {
        $timezone = $establishment->timezone ?: 'Africa/Kinshasa';
        $today = CarbonImmutable::today($timezone);

        $cashboxes = $establishment->cashboxes()
            ->withSum(['movements as total_in' => fn ($query) => $query->where('status', 'valide')->where('direction', 'entree')], 'amount')
            ->withSum(['movements as total_out' => fn ($query) => $query->where('status', 'valide')->where('direction', 'sortie')], 'amount')
            ->withSum(['movements as today_in' => fn ($query) => $query->where('status', 'valide')->where('direction', 'entree')->where('occurred_at', '>=', $today->startOfDay())->where('occurred_at', '<', $today->addDay()->startOfDay())], 'amount')
            ->withSum(['movements as today_out' => fn ($query) => $query->where('status', 'valide')->where('direction', 'sortie')->where('occurred_at', '>=', $today->startOfDay())->where('occurred_at', '<', $today->addDay()->startOfDay())], 'amount')
            ->orderBy('name')
            ->get();

        return response()->json([
            'data' => $cashboxes->map(fn (Cashbox $cashbox): array => [
                'id' => (string) $cashbox->getKey(),
                'establishment_id' => (string) $cashbox->establishment_id,
                'name' => $cashbox->name,
                'channel' => $cashbox->channel,
                'currency' => $cashbox->currency,
                'status' => $cashbox->status,
                'opening_balance' => $cashbox->opening_balance,
                'balance' => number_format((float) $cashbox->opening_balance + (float) ($cashbox->total_in ?? 0) - (float) ($cashbox->total_out ?? 0), 2, '.', ''),
                'today_in' => number_format((float) ($cashbox->today_in ?? 0), 2, '.', ''),
                'today_out' => number_format((float) ($cashbox->today_out ?? 0), 2, '.', ''),
                'opened_at' => $cashbox->opened_at?->toISOString(),
                'closed_at' => $cashbox->closed_at?->toISOString(),
                'last_counted_balance' => $cashbox->last_counted_balance,
            ]),
        ]);
    }

    public function store(Request $request, Establishment $establishment): JsonResponse
    {
        $validated = $request->validate([
            'name' => [
                'required',
                'string',
                'min:1',
                'max:120',
                Rule::unique('cashboxes', 'name')->where(fn (QueryBuilder $query) => $query->where('establishment_id', $establishment->getKey())),
            ],
            'channel' => ['required', Rule::in(['especes', 'banque', 'mobile_money'])],
            'currency' => ['required', Rule::in(['USD', 'CDF'])],
            'opening_balance' => ['sometimes', 'numeric', 'min:0', 'max:999999999999.99', 'regex:/^\d{1,12}(?:\.\d{1,2})?$/'],
        ]);
        $validated['name'] = trim($validated['name']);

        $cashbox = $establishment->cashboxes()->create([
            ...$validated,
            'status' => 'fermee',
            'opening_balance' => number_format((float) ($validated['opening_balance'] ?? 0), 2, '.', ''),
            'created_by_user_id' => $request->user()?->getAuthIdentifier(),
        ]);

        return response()->json(['data' => $this->cashboxPayload($cashbox, 0, 0, 0, 0)], Response::HTTP_CREATED);
    }

    public function movements(Request $request, Establishment $establishment): JsonResponse
    {
        $validated = $request->validate([
            'cashbox_id' => [
                'sometimes',
                'nullable',
                'integer',
                Rule::exists('cashboxes', 'id')->where(fn (QueryBuilder $query) => $query->where('establishment_id', $establishment->getKey())),
            ],
        ]);

        $movements = $establishment->cashMovements()
            ->with(['cashbox', 'recordedBy'])
            ->when(isset($validated['cashbox_id']), fn ($query) => $query->where('cashbox_id', $validated['cashbox_id']))
            ->orderByDesc('occurred_at')
            ->orderByDesc('id')
            ->limit(500)
            ->get();

        return response()->json([
            'data' => $movements->map(fn (CashMovement $movement): array => [
                'id' => (string) $movement->getKey(),
                'schoolId' => (string) $movement->establishment_id,
                'cashboxId' => (string) $movement->cashbox_id,
                'cashboxName' => $movement->cashbox?->name ?? '',
                'direction' => $movement->direction,
                'amount' => $movement->amount,
                'currency' => $movement->cashbox?->currency ?? 'USD',
                'label' => $movement->label,
                'source' => $movement->source,
                'sourceRef' => $movement->source_ref,
                'date' => $movement->occurred_at?->toISOString(),
                'actor' => $movement->recordedBy?->name ?? '',
                'status' => $movement->status,
            ]),
        ]);
    }

    public function open(Request $request, Establishment $establishment, int $cashbox): Response
    {
        DB::transaction(function () use ($establishment, $cashbox): void {
            $record = $establishment->cashboxes()->whereKey($cashbox)->lockForUpdate()->firstOrFail();

            if ($record->status === 'ouverte') {
                throw ValidationException::withMessages([
                    'cashbox' => ['Cette caisse est déjà ouverte.'],
                ]);
            }

            $record->update([
                'status' => 'ouverte',
                'opened_at' => now(),
                'closed_at' => null,
            ]);
        }, 3);

        return response()->noContent();
    }

    public function close(Request $request, Establishment $establishment, int $cashbox): JsonResponse
    {
        $validated = $request->validate([
            'counted' => ['required', 'numeric', 'min:0', 'max:999999999999.99', 'regex:/^\d{1,12}(?:\.\d{1,2})?$/'],
            'note' => ['nullable', 'string', 'max:1000'],
        ]);

        $difference = DB::transaction(function () use ($establishment, $cashbox, $request, $validated): float {
            $record = $establishment->cashboxes()->whereKey($cashbox)->lockForUpdate()->firstOrFail();

            if ($record->status !== 'ouverte') {
                throw ValidationException::withMessages([
                    'cashbox' => ['Cette caisse est déjà fermée.'],
                ]);
            }

            $totalIn = $record->movements()->where('status', 'valide')->where('direction', 'entree')->sum('amount');
            $totalOut = $record->movements()->where('status', 'valide')->where('direction', 'sortie')->sum('amount');
            $theoretical = round((float) $record->opening_balance + (float) $totalIn - (float) $totalOut, 2);
            $counted = round((float) $validated['counted'], 2);
            $difference = round($counted - $theoretical, 2);

            if ($difference !== 0.0 && mb_strlen(trim((string) ($validated['note'] ?? ''))) < 5) {
                throw ValidationException::withMessages([
                    'note' => ['Une observation d’au moins cinq caractères est obligatoire en cas d’écart.'],
                ]);
            }

            if ($difference !== 0.0) {
                $record->movements()->create([
                    'establishment_id' => $establishment->getKey(),
                    'direction' => $difference > 0 ? 'entree' : 'sortie',
                    'amount' => number_format(abs($difference), 2, '.', ''),
                    'label' => 'Écart de clôture — '.trim($validated['note']),
                    'source' => 'ajustement',
                    'source_ref' => null,
                    'recorded_by_user_id' => $request->user()?->getAuthIdentifier(),
                    'status' => 'valide',
                    'occurred_at' => now(),
                ]);
            }

            $record->update([
                'status' => 'fermee',
                'closed_at' => now(),
                'last_counted_balance' => number_format($counted, 2, '.', ''),
            ]);

            return $difference;
        }, 3);

        return response()->json(['data' => ['difference' => number_format($difference, 2, '.', '')]]);
    }

    /** @return array<string, mixed> */
    private function cashboxPayload(Cashbox $cashbox, float $totalIn, float $totalOut, float $todayIn, float $todayOut): array
    {
        return [
            'id' => (string) $cashbox->getKey(),
            'establishment_id' => (string) $cashbox->establishment_id,
            'name' => $cashbox->name,
            'channel' => $cashbox->channel,
            'currency' => $cashbox->currency,
            'status' => $cashbox->status,
            'opening_balance' => $cashbox->opening_balance,
            'balance' => number_format((float) $cashbox->opening_balance + $totalIn - $totalOut, 2, '.', ''),
            'today_in' => number_format($todayIn, 2, '.', ''),
            'today_out' => number_format($todayOut, 2, '.', ''),
            'opened_at' => $cashbox->opened_at?->toISOString(),
            'closed_at' => $cashbox->closed_at?->toISOString(),
            'last_counted_balance' => $cashbox->last_counted_balance,
        ];
    }
}
