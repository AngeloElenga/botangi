<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Cashbox;
use App\Models\CashClosure;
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
            ->withSum(['movements as before_today_in' => fn ($query) => $query->where('status', 'valide')->where('direction', 'entree')->where('occurred_at', '<', $today->startOfDay())], 'amount')
            ->withSum(['movements as before_today_out' => fn ($query) => $query->where('status', 'valide')->where('direction', 'sortie')->where('occurred_at', '<', $today->startOfDay())], 'amount')
            ->withSum(['movements as today_in' => fn ($query) => $query->where('status', 'valide')->where('direction', 'entree')->where('occurred_at', '>=', $today->startOfDay())->where('occurred_at', '<', $today->addDay()->startOfDay())], 'amount')
            ->withSum(['movements as today_out' => fn ($query) => $query->where('status', 'valide')->where('direction', 'sortie')->where('occurred_at', '>=', $today->startOfDay())->where('occurred_at', '<', $today->addDay()->startOfDay())], 'amount')
            ->orderBy('name')
            ->get();

        return response()->json([
            'data' => $cashboxes->map(function (Cashbox $cashbox): array {
                $beforeTodayIn = (float) ($cashbox->before_today_in ?? 0);
                $beforeTodayOut = (float) ($cashbox->before_today_out ?? 0);
                $todayOpening = round((float) $cashbox->opening_balance + $beforeTodayIn - $beforeTodayOut, 2);
                $todayIn = (float) ($cashbox->today_in ?? 0);
                $todayOut = (float) ($cashbox->today_out ?? 0);

                return [
                    'id' => (string) $cashbox->getKey(),
                    'establishment_id' => (string) $cashbox->establishment_id,
                    'name' => $cashbox->name,
                    'channel' => $cashbox->channel,
                    'currency' => $cashbox->currency,
                    'status' => $cashbox->status,
                    'opening_balance' => $cashbox->opening_balance,
                    'balance' => number_format((float) $cashbox->opening_balance + (float) ($cashbox->total_in ?? 0) - (float) ($cashbox->total_out ?? 0), 2, '.', ''),
                    'today_opening_balance' => number_format($todayOpening, 2, '.', ''),
                    'today_in' => number_format($todayIn, 2, '.', ''),
                    'today_out' => number_format($todayOut, 2, '.', ''),
                    'today_theoretical_balance' => number_format($todayOpening + $todayIn - $todayOut, 2, '.', ''),
                    'opened_at' => $cashbox->opened_at?->toISOString(),
                    'closed_at' => $cashbox->closed_at?->toISOString(),
                    'last_counted_balance' => $cashbox->last_counted_balance,
                ];
            }),
        ]);
    }

    public function closures(Request $request, Establishment $establishment): JsonResponse
    {
        $validated = $request->validate([
            'cashbox_id' => [
                'sometimes',
                'nullable',
                'integer',
                Rule::exists('cashboxes', 'id')->where(fn (QueryBuilder $query) => $query->where('establishment_id', $establishment->getKey())),
            ],
        ]);

        $closures = $establishment->cashClosures()
            ->with(['cashbox', 'closedBy'])
            ->when(isset($validated['cashbox_id']), fn ($query) => $query->where('cashbox_id', $validated['cashbox_id']))
            ->orderByDesc('closed_at')
            ->orderByDesc('id')
            ->limit(500)
            ->get();

        return response()->json([
            'data' => $closures->map(fn (CashClosure $closure): array => $this->closurePayload($closure)),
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

        return response()->json(['data' => $this->cashboxPayload($cashbox, 0, 0, 0, 0, (float) $cashbox->opening_balance)], Response::HTTP_CREATED);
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

        [$difference, $closure] = DB::transaction(function () use ($establishment, $cashbox, $request, $validated): array {
            $record = $establishment->cashboxes()->whereKey($cashbox)->lockForUpdate()->firstOrFail();

            if ($record->status !== 'ouverte') {
                throw ValidationException::withMessages([
                    'cashbox' => ['Cette caisse est déjà fermée.'],
                ]);
            }

            $timezone = $establishment->timezone ?: 'Africa/Kinshasa';
            $closedAt = CarbonImmutable::now($timezone);
            $dayStart = $closedAt->startOfDay();
            $movements = $record->movements()->where('status', 'valide');
            $beforeTodayIn = (clone $movements)->where('direction', 'entree')->where('occurred_at', '<', $dayStart)->sum('amount');
            $beforeTodayOut = (clone $movements)->where('direction', 'sortie')->where('occurred_at', '<', $dayStart)->sum('amount');
            $todayIn = (clone $movements)->where('direction', 'entree')->where('occurred_at', '>=', $dayStart)->where('occurred_at', '<=', $closedAt)->sum('amount');
            $todayOut = (clone $movements)->where('direction', 'sortie')->where('occurred_at', '>=', $dayStart)->where('occurred_at', '<=', $closedAt)->sum('amount');
            $todayOpening = round((float) $record->opening_balance + (float) $beforeTodayIn - (float) $beforeTodayOut, 2);
            $theoretical = round($todayOpening + (float) $todayIn - (float) $todayOut, 2);
            $counted = round((float) $validated['counted'], 2);
            $difference = round($counted - $theoretical, 2);

            if ($difference !== 0.0 && mb_strlen(trim((string) ($validated['note'] ?? ''))) < 5) {
                throw ValidationException::withMessages([
                    'note' => ['Une observation d’au moins cinq caractères est obligatoire en cas d’écart.'],
                ]);
            }

            $closure = $establishment->cashClosures()->create([
                'cashbox_id' => $record->getKey(),
                'closure_date' => $closedAt->toDateString(),
                'opening_balance' => number_format($todayOpening, 2, '.', ''),
                'total_in' => number_format((float) $todayIn, 2, '.', ''),
                'total_out' => number_format((float) $todayOut, 2, '.', ''),
                'theoretical_balance' => number_format($theoretical, 2, '.', ''),
                'counted_balance' => number_format($counted, 2, '.', ''),
                'difference' => number_format($difference, 2, '.', ''),
                'note' => isset($validated['note']) ? trim($validated['note']) : null,
                'closed_by_user_id' => $request->user()?->getAuthIdentifier(),
                'closed_at' => $closedAt,
            ]);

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
                    'occurred_at' => $closedAt,
                ]);
            }

            $record->update([
                'status' => 'fermee',
                'closed_at' => $closedAt,
                'last_counted_balance' => number_format($counted, 2, '.', ''),
            ]);

            return [$difference, $closure->load(['cashbox', 'closedBy'])];
        }, 3);

        return response()->json([
            'data' => [
                'difference' => number_format($difference, 2, '.', ''),
                'closure' => $this->closurePayload($closure),
            ],
        ]);
    }

    /** @return array<string, mixed> */
    private function cashboxPayload(Cashbox $cashbox, float $totalIn, float $totalOut, float $todayIn, float $todayOut, float $todayOpening): array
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
            'today_opening_balance' => number_format($todayOpening, 2, '.', ''),
            'today_in' => number_format($todayIn, 2, '.', ''),
            'today_out' => number_format($todayOut, 2, '.', ''),
            'today_theoretical_balance' => number_format($todayOpening + $todayIn - $todayOut, 2, '.', ''),
            'opened_at' => $cashbox->opened_at?->toISOString(),
            'closed_at' => $cashbox->closed_at?->toISOString(),
            'last_counted_balance' => $cashbox->last_counted_balance,
        ];
    }

    /** @return array<string, mixed> */
    private function closurePayload(CashClosure $closure): array
    {
        return [
            'id' => (string) $closure->getKey(),
            'establishment_id' => (string) $closure->establishment_id,
            'cashbox_id' => (string) $closure->cashbox_id,
            'cashbox_name' => $closure->cashbox?->name ?? '',
            'currency' => $closure->cashbox?->currency ?? 'USD',
            'closure_date' => $closure->closure_date?->toDateString(),
            'opening_balance' => $closure->opening_balance,
            'total_in' => $closure->total_in,
            'total_out' => $closure->total_out,
            'theoretical_balance' => $closure->theoretical_balance,
            'counted_balance' => $closure->counted_balance,
            'difference' => $closure->difference,
            'note' => $closure->note,
            'closed_by' => $closure->closedBy?->name ?? '',
            'closed_at' => $closure->closed_at?->toISOString(),
        ];
    }
}
