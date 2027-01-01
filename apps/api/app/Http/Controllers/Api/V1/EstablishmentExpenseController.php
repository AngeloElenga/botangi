<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\ExpenseResource;
use App\Models\Establishment;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\ExpensePayment;
use App\Services\DocumentVerificationToken;
use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

class EstablishmentExpenseController extends Controller
{
    public function categories(Establishment $establishment): JsonResponse
    {
        DB::transaction(function () use ($establishment): void {
            Establishment::query()->whereKey($establishment->getKey())->lockForUpdate()->firstOrFail();
            ExpenseCategory::ensureStandardFor($establishment);
        }, 3);

        return response()->json([
            'data' => $establishment->expenseCategories()
                ->where('is_active', true)
                ->orderBy('name')
                ->get()
                ->map(fn (ExpenseCategory $category): array => $this->categoryPayload($category)),
        ]);
    }

    public function storeCategory(Request $request, Establishment $establishment): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'min:2', 'max:120'],
            'monthly_budget_usd' => ['sometimes', 'numeric', 'min:0', 'max:9999999999999999.99', 'decimal:0,2'],
            'monthly_budget_cdf' => ['sometimes', 'numeric', 'min:0', 'max:9999999999999999.99', 'decimal:0,2'],
        ]);
        $name = trim($validated['name']);
        $baseCode = Str::slug($name, '_');
        $baseCode = $baseCode !== '' ? Str::substr($baseCode, 0, 48) : 'rubrique';

        $category = DB::transaction(function () use ($establishment, $validated, $name, $baseCode): ExpenseCategory {
            Establishment::query()->whereKey($establishment->getKey())->lockForUpdate()->firstOrFail();
            $code = $baseCode;
            for ($sequence = 2; $establishment->expenseCategories()->where('code', $code)->exists(); $sequence++) {
                $code = Str::substr($baseCode, 0, 59 - strlen((string) $sequence)).'_'.(string) $sequence;
            }

            return $establishment->expenseCategories()->create([
                'code' => $code,
                'name' => $name,
                'monthly_budget_usd' => number_format((float) ($validated['monthly_budget_usd'] ?? 0), 2, '.', ''),
                'monthly_budget_cdf' => number_format((float) ($validated['monthly_budget_cdf'] ?? 0), 2, '.', ''),
                'is_active' => true,
            ]);
        }, 3);

        return response()->json(['data' => $this->categoryPayload($category)], Response::HTTP_CREATED);
    }

    public function updateCategory(Request $request, Establishment $establishment, int $category): JsonResponse
    {
        if ($request->exists('name')) {
            $request->merge(['name' => trim((string) $request->input('name'))]);
        }
        $record = $establishment->expenseCategories()->whereKey($category)->firstOrFail();
        $validated = $request->validate([
            'name' => [
                'sometimes', 'required', 'string', 'min:2', 'max:120',
                Rule::unique('expense_categories', 'name')
                    ->where(fn (QueryBuilder $query) => $query->where('establishment_id', $establishment->getKey()))
                    ->ignore($record->getKey()),
            ],
            'monthly_budget_usd' => ['sometimes', 'numeric', 'min:0', 'max:9999999999999999.99', 'decimal:0,2'],
            'monthly_budget_cdf' => ['sometimes', 'numeric', 'min:0', 'max:9999999999999999.99', 'decimal:0,2'],
        ]);

        if ($validated === []) {
            throw ValidationException::withMessages([
                'category' => ['Modifiez le nom ou au moins un budget.'],
            ]);
        }

        if (array_key_exists('name', $validated)) {
            $validated['name'] = trim($validated['name']);
        }
        $record->update($validated);

        return response()->json(['data' => $this->categoryPayload($record->refresh())]);
    }

    public function deleteCategory(Establishment $establishment, int $category): Response
    {
        DB::transaction(function () use ($establishment, $category): void {
            $record = $establishment->expenseCategories()->whereKey($category)->lockForUpdate()->firstOrFail();
            if ($record->is_active) {
                $record->update(['is_active' => false]);
            }
        }, 3);

        return response()->noContent();
    }

    public function index(Establishment $establishment): JsonResponse
    {
        $expenses = $establishment->expenses()
            ->with(['category', 'events.recordedBy', 'payments.cashbox'])
            ->orderByDesc('expense_date')
            ->orderByDesc('id')
            ->limit(500)
            ->get();

        return ExpenseResource::collection($expenses)->response();
    }

    public function store(Request $request, Establishment $establishment): JsonResponse
    {
        $validated = $request->validate([
            'category_id' => [
                'required',
                'integer',
                Rule::exists('expense_categories', 'id')->where(fn (QueryBuilder $query) => $query
                    ->where('establishment_id', $establishment->getKey())
                    ->where('is_active', true)),
            ],
            'description' => ['required', 'string', 'min:3', 'max:255'],
            'beneficiary' => ['required', 'string', 'min:2', 'max:180'],
            'amount' => ['required', 'numeric', 'gt:0', 'max:9999999999999999.99', 'decimal:0,2'],
            'currency' => ['required', Rule::in(['USD', 'CDF'])],
            'date' => ['required', 'date_format:Y-m-d'],
            'submit' => ['sometimes', 'boolean'],
            'attachment' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:10240'],
        ]);

        $attachmentPath = $request->file('attachment')?->store('expense-attachments/'.$establishment->getKey(), 'local');

        try {
            $expense = DB::transaction(function () use ($request, $establishment, $validated, $attachmentPath): Expense {
                Establishment::query()->whereKey($establishment->getKey())->lockForUpdate()->firstOrFail();
                $category = $establishment->expenseCategories()
                    ->whereKey($validated['category_id'])
                    ->where('is_active', true)
                    ->firstOrFail();
                $expenseDate = CarbonImmutable::parse($validated['date']);
                $yearStart = $expenseDate->startOfYear()->toDateString();
                $yearEnd = $expenseDate->endOfYear()->toDateString();
                $sequence = $establishment->expenses()
                    ->whereBetween('expense_date', [$yearStart, $yearEnd])
                    ->count() + 1;
                $schoolCode = Str::upper(Str::substr((string) ($establishment->code ?: 'ETB'.$establishment->getKey()), 0, 20));
                $reference = sprintf('DEP-%s-%s-%04d', $schoolCode, $expenseDate->format('y'), $sequence);
                $submitted = (bool) ($validated['submit'] ?? false);

                $expense = $establishment->expenses()->create([
                    'expense_category_id' => $category->getKey(),
                    'reference' => $reference,
                    'description' => trim($validated['description']),
                    'beneficiary' => trim($validated['beneficiary']),
                    'amount' => number_format((float) $validated['amount'], 2, '.', ''),
                    'currency' => $validated['currency'],
                    'expense_date' => $validated['date'],
                    'status' => $submitted ? Expense::STATUS_PENDING : Expense::STATUS_DRAFT,
                    'paid_amount' => '0.00',
                    'attachment_path' => $attachmentPath,
                    'attachment_name' => $request->file('attachment')?->getClientOriginalName(),
                    'created_by_user_id' => $request->user()?->getAuthIdentifier(),
                    'submitted_at' => $submitted ? now() : null,
                ]);

                $this->recordEvent(
                    $expense,
                    $request,
                    $submitted ? 'Dépense créée et soumise' : 'Brouillon de dépense créé',
                );

                return $expense;
            }, 3);
        } catch (Throwable $exception) {
            if ($attachmentPath !== null) {
                Storage::disk('local')->delete($attachmentPath);
            }

            throw $exception;
        }

        return (new ExpenseResource($this->loadExpense($establishment, $expense->getKey())))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }

    public function update(Request $request, Establishment $establishment, int $expense): JsonResponse
    {
        $validated = $request->validate([
            'category_id' => [
                'required',
                'integer',
                Rule::exists('expense_categories', 'id')->where(fn (QueryBuilder $query) => $query
                    ->where('establishment_id', $establishment->getKey())
                    ->where('is_active', true)),
            ],
            'description' => ['required', 'string', 'min:3', 'max:255'],
            'beneficiary' => ['required', 'string', 'min:2', 'max:180'],
            'amount' => ['required', 'numeric', 'gt:0', 'max:9999999999999999.99', 'decimal:0,2'],
            'currency' => ['required', Rule::in(['USD', 'CDF'])],
            'date' => ['required', 'date_format:Y-m-d'],
        ]);

        $updated = DB::transaction(function () use ($request, $establishment, $expense, $validated): Expense {
            $record = $establishment->expenses()->whereKey($expense)->lockForUpdate()->firstOrFail();

            if ((float) $record->paid_amount > 0) {
                throw ValidationException::withMessages([
                    'expense' => ['Cette depense a deja ete payee en tout ou en partie. Ses montants ne peuvent plus etre modifies; utilisez la correction comptable appropriee.'],
                ]);
            }

            if (! in_array($record->status, [
                Expense::STATUS_DRAFT,
                Expense::STATUS_PENDING,
                Expense::STATUS_APPROVED,
                Expense::STATUS_REJECTED,
            ], true)) {
                throw ValidationException::withMessages([
                    'expense' => ['Cette depense ne peut plus etre modifiee dans son etat actuel.'],
                ]);
            }

            $before = [
                'category' => $record->category?->name,
                'description' => $record->description,
                'beneficiary' => $record->beneficiary,
                'amount' => (string) $record->amount,
                'currency' => $record->currency,
                'date' => $record->expense_date?->toDateString(),
                'status' => $record->status,
            ];
            $wasApproved = $record->status === Expense::STATUS_APPROVED;
            $needsApproval = in_array($record->status, [Expense::STATUS_PENDING, Expense::STATUS_APPROVED], true);

            $record->update([
                'expense_category_id' => $validated['category_id'],
                'description' => trim($validated['description']),
                'beneficiary' => trim($validated['beneficiary']),
                'amount' => number_format((float) $validated['amount'], 2, '.', ''),
                'currency' => $validated['currency'],
                'expense_date' => $validated['date'],
                'status' => $wasApproved ? Expense::STATUS_PENDING : $record->status,
                'submitted_at' => $needsApproval ? now() : $record->submitted_at,
                'approved_at' => $wasApproved ? null : $record->approved_at,
                'approved_by_user_id' => $wasApproved ? null : $record->approved_by_user_id,
            ]);

            $after = [
                'rubrique' => $record->category()->value('name'),
                'description' => $record->description,
                'beneficiaire' => $record->beneficiary,
                'montant' => (string) $record->amount.' '.$record->currency,
                'date' => $record->expense_date?->toDateString(),
            ];
            $action = $needsApproval
                ? 'Modification de depense soumise pour approbation'
                : 'Depense modifiee';
            $this->recordEvent($record, $request, $action, 'Avant : '.json_encode($before, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES).' | Apres : '.json_encode($after, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));

            return $record;
        }, 3);

        return (new ExpenseResource($this->loadExpense($establishment, $updated->getKey())))->response();
    }

    public function submit(Request $request, Establishment $establishment, int $expense): JsonResponse
    {
        return $this->transition($request, $establishment, $expense, 'submit');
    }

    public function approve(Request $request, Establishment $establishment, int $expense): JsonResponse
    {
        return $this->transition($request, $establishment, $expense, 'approve');
    }

    public function reject(Request $request, Establishment $establishment, int $expense): JsonResponse
    {
        return $this->transition($request, $establishment, $expense, 'reject');
    }

    public function cancel(Request $request, Establishment $establishment, int $expense): JsonResponse
    {
        return $this->transition($request, $establishment, $expense, 'cancel');
    }

    public function pay(Request $request, Establishment $establishment, int $expense): JsonResponse
    {
        $validated = $request->validate([
            'amount' => ['required', 'numeric', 'gt:0', 'max:9999999999999999.99', 'decimal:0,2'],
            'cashbox_id' => [
                'required',
                'integer',
                Rule::exists('cashboxes', 'id')->where(fn (QueryBuilder $query) => $query
                    ->where('establishment_id', $establishment->getKey())),
            ],
            'idempotency_key' => ['required', 'uuid'],
        ]);
        $amountReceived = round((float) $validated['amount'], 2, PHP_ROUND_HALF_UP);
        $fingerprint = hash('sha256', implode('|', [
            (string) $expense,
            (string) $validated['cashbox_id'],
            number_format($amountReceived, 2, '.', ''),
        ]));

        $result = DB::transaction(function () use ($request, $establishment, $expense, $validated, $amountReceived, $fingerprint): array {
            $lockedExpense = $establishment->expenses()->whereKey($expense)->lockForUpdate()->firstOrFail();
            $existingPayment = ExpensePayment::query()
                ->where('idempotency_key', $validated['idempotency_key'])
                ->first();

            if ($existingPayment !== null) {
                abort_unless($existingPayment->request_fingerprint === $fingerprint, Response::HTTP_CONFLICT, 'Cette clé a déjà servi à une autre demande de paiement.');

                return [$this->loadExpense($establishment, $lockedExpense->getKey()), false];
            }

            if (! in_array($lockedExpense->status, [Expense::STATUS_APPROVED, Expense::STATUS_PARTIALLY_PAID], true)) {
                throw ValidationException::withMessages([
                    'expense' => ['Seule une dépense approuvée et non soldée peut être payée.'],
                ]);
            }

            $cashbox = $establishment->cashboxes()->whereKey($validated['cashbox_id'])->lockForUpdate()->firstOrFail();
            if ($cashbox->status !== 'ouverte') {
                throw ValidationException::withMessages([
                    'cashbox_id' => ['La caisse choisie est fermée. Ouvrez-la avant de payer la dépense.'],
                ]);
            }

            $amountApplied = $amountReceived;
            $exchangeRate = null;
            $exchangeRateDate = null;
            $exchangeRateScope = null;
            $paidAt = CarbonImmutable::now($establishment->timezone ?: 'Africa/Kinshasa');

            if ($cashbox->currency !== $lockedExpense->currency) {
                $dailyRate = $establishment->exchangeRates()
                    ->where('effective_date', $paidAt->toDateString())
                    ->lockForUpdate()
                    ->first();

                if ($dailyRate === null) {
                    throw ValidationException::withMessages([
                        'currency' => ['Aucun taux USD/CDF de cet établissement n’est enregistré pour aujourd’hui. Saisissez le taux du jour avant de convertir ce paiement.'],
                    ]);
                }

                $exchangeRate = (float) $dailyRate->cdf_per_usd;
                $exchangeRateDate = $paidAt->toDateString();
                $exchangeRateScope = 'etablissement';
                $amountApplied = $this->convertAmount($amountReceived, $cashbox->currency, $lockedExpense->currency, $exchangeRate);
            }

            if ($amountApplied <= 0) {
                throw ValidationException::withMessages([
                    'amount' => ['Le montant converti est trop faible pour régler une partie de la dépense.'],
                ]);
            }

            $remaining = round((float) $lockedExpense->amount - (float) $lockedExpense->paid_amount, 2, PHP_ROUND_HALF_UP);
            if ($amountApplied > $remaining) {
                throw ValidationException::withMessages([
                    'amount' => ['Le montant imputé dépasse le solde restant de '.number_format($remaining, 2, ',', ' ').' '.$lockedExpense->currency.'.'],
                ]);
            }

            $totalIn = (float) $cashbox->movements()->where('status', 'valide')->where('direction', 'entree')->sum('amount');
            $totalOut = (float) $cashbox->movements()->where('status', 'valide')->where('direction', 'sortie')->sum('amount');
            $cashBalance = round((float) $cashbox->opening_balance + $totalIn - $totalOut, 2, PHP_ROUND_HALF_UP);
            if ($amountReceived > $cashBalance) {
                throw ValidationException::withMessages([
                    'amount' => ['Le solde de la caisse est insuffisant dans la devise choisie.'],
                ]);
            }

            $payment = $lockedExpense->payments()->create([
                'cashbox_id' => $cashbox->getKey(),
                'amount_received' => number_format($amountReceived, 2, '.', ''),
                'currency_received' => $cashbox->currency,
                'amount_applied' => number_format($amountApplied, 2, '.', ''),
                'currency_applied' => $lockedExpense->currency,
                'exchange_rate' => $exchangeRate,
                'exchange_rate_date' => $exchangeRateDate,
                'exchange_rate_scope' => $exchangeRateScope,
                'idempotency_key' => $validated['idempotency_key'],
                'request_fingerprint' => $fingerprint,
                'recorded_by_user_id' => $request->user()?->getAuthIdentifier(),
                'paid_at' => $paidAt,
            ]);

            $newPaidAmount = round((float) $lockedExpense->paid_amount + $amountApplied, 2, PHP_ROUND_HALF_UP);
            $isPaid = $newPaidAmount >= (float) $lockedExpense->amount;
            $lockedExpense->update([
                'paid_amount' => number_format($newPaidAmount, 2, '.', ''),
                'status' => $isPaid ? Expense::STATUS_PAID : Expense::STATUS_PARTIALLY_PAID,
            ]);

            $cashbox->movements()->create([
                'establishment_id' => $establishment->getKey(),
                'direction' => 'sortie',
                'amount' => number_format($amountReceived, 2, '.', ''),
                'label' => 'Paiement de dépense — '.$lockedExpense->reference,
                'source' => 'depense',
                'source_ref' => (string) $payment->getKey(),
                'expense_payment_id' => $payment->getKey(),
                'recorded_by_user_id' => $request->user()?->getAuthIdentifier(),
                'status' => 'valide',
                'occurred_at' => $paidAt,
            ]);

            $this->recordEvent(
                $lockedExpense,
                $request,
                'Décaissement de '.number_format($amountReceived, 2, ',', ' ').' '.$cashbox->currency
                    .' imputé à '.number_format($amountApplied, 2, ',', ' ').' '.$lockedExpense->currency,
            );

            return [$this->loadExpense($establishment, $lockedExpense->getKey()), true];
        }, 3);

        return (new ExpenseResource($result[0]))
            ->response()
            ->setStatusCode($result[1] ? Response::HTTP_CREATED : Response::HTTP_OK);
    }

    public function attachment(Establishment $establishment, int $expense): Response
    {
        $record = $establishment->expenses()->whereKey($expense)->firstOrFail();
        abort_if($record->attachment_path === null || ! Storage::disk('local')->exists($record->attachment_path), Response::HTTP_NOT_FOUND);

        return Storage::disk('local')->download($record->attachment_path, $record->attachment_name ?: 'justificatif');
    }

    public function voucher(Establishment $establishment, int $expense, int $payment, DocumentVerificationToken $verificationTokens): Response
    {
        $expenseRecord = $establishment->expenses()
            ->with(['establishment', 'category'])
            ->whereKey($expense)
            ->firstOrFail();
        $paymentRecord = $expenseRecord->payments()
            ->with(['cashbox', 'recordedBy', 'cashMovement'])
            ->whereKey($payment)
            ->firstOrFail();

        abort_unless(
            $paymentRecord->cashMovement?->status === 'valide' && $paymentRecord->cashMovement->direction === 'sortie',
            404,
        );

        return response()->view('expense-disbursement-voucher', [
            'payment' => $paymentRecord,
            'verificationToken' => $verificationTokens->create('expense_payment', (int) $paymentRecord->getKey()),
        ]);
    }

    private function transition(Request $request, Establishment $establishment, int $expense, string $action): JsonResponse
    {
        $validated = $request->validate(['note' => ['nullable', 'string', 'max:1000']]);
        $note = trim((string) ($validated['note'] ?? ''));

        if (in_array($action, ['reject', 'cancel'], true) && $note === '') {
            throw ValidationException::withMessages([
                'note' => ['Un motif est obligatoire pour rejeter ou annuler une dépense.'],
            ]);
        }

        $expenseRecord = DB::transaction(function () use ($request, $establishment, $expense, $action, $note): Expense {
            $record = $establishment->expenses()->whereKey($expense)->lockForUpdate()->firstOrFail();
            $nextStatus = match ($action) {
                'submit' => in_array($record->status, [Expense::STATUS_DRAFT, Expense::STATUS_REJECTED], true)
                    ? Expense::STATUS_PENDING
                    : null,
                'approve' => $record->status === Expense::STATUS_PENDING ? Expense::STATUS_APPROVED : null,
                'reject' => $record->status === Expense::STATUS_PENDING ? Expense::STATUS_REJECTED : null,
                'cancel' => in_array($record->status, [Expense::STATUS_DRAFT, Expense::STATUS_PENDING, Expense::STATUS_APPROVED, Expense::STATUS_REJECTED], true)
                    && (float) $record->paid_amount === 0.0
                    ? Expense::STATUS_CANCELLED
                    : null,
                default => null,
            };

            if ($nextStatus === null) {
                throw ValidationException::withMessages([
                    'expense' => ['Cette action n’est pas possible avec le statut actuel de la dépense.'],
                ]);
            }

            $record->update([
                'status' => $nextStatus,
                'submitted_at' => $action === 'submit' ? now() : $record->submitted_at,
                'approved_at' => $action === 'approve' ? now() : $record->approved_at,
                'approved_by_user_id' => $action === 'approve' ? $request->user()?->getAuthIdentifier() : $record->approved_by_user_id,
            ]);

            $labels = [
                'submit' => 'Dépense soumise pour approbation',
                'approve' => 'Dépense approuvée',
                'reject' => 'Dépense rejetée',
                'cancel' => 'Dépense annulée',
            ];
            $this->recordEvent($record, $request, $labels[$action], $note !== '' ? $note : null);

            return $record;
        }, 3);

        return (new ExpenseResource($this->loadExpense($establishment, $expenseRecord->getKey())))->response();
    }

    private function convertAmount(float $amount, string $fromCurrency, string $toCurrency, float $cdfPerUsd): float
    {
        $converted = $fromCurrency === 'USD'
            ? $amount * $cdfPerUsd
            : $amount / $cdfPerUsd;

        return round($converted, 2, PHP_ROUND_HALF_UP);
    }

    private function recordEvent(Expense $expense, Request $request, string $action, ?string $note = null): void
    {
        $expense->events()->create([
            'recorded_by_user_id' => $request->user()?->getAuthIdentifier(),
            'action' => $action,
            'note' => $note,
            'created_at' => now(),
        ]);
    }

    private function loadExpense(Establishment $establishment, int $expense): Expense
    {
        return $establishment->expenses()->with(['category', 'events.recordedBy', 'payments.cashbox'])->whereKey($expense)->firstOrFail();
    }

    /** @return array<string, mixed> */
    private function categoryPayload(ExpenseCategory $category): array
    {
        return [
            'id' => (string) $category->getKey(),
            'establishment_id' => (string) $category->establishment_id,
            'code' => $category->code,
            'label' => $category->name,
            'monthly_budget_usd' => $category->monthly_budget_usd,
            'monthly_budget_cdf' => $category->monthly_budget_cdf,
            'is_active' => $category->is_active,
        ];
    }
}
