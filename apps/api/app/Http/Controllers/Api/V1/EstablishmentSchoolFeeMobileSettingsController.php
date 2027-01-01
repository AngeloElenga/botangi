<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Establishment;
use App\Models\SchoolFeeMobilePaymentSetting;
use App\Models\SchoolFeeMobileTransaction;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class EstablishmentSchoolFeeMobileSettingsController extends Controller
{
    public function show(Establishment $establishment): JsonResponse
    {
        $setting = $this->setting($establishment);

        return response()->json(['data' => $this->payload($setting)]);
    }

    public function update(Request $request, Establishment $establishment): JsonResponse
    {
        $validated = $request->validate([
            'settlement_mode' => ['required', Rule::in(SchoolFeeMobileTransaction::SETTLEMENT_MODES)],
            'merchant_credentials' => ['nullable', 'array'],
            'merchant_credentials.merchant_id' => ['nullable', 'string', 'max:190'],
            'merchant_credentials.api_key' => ['nullable', 'string', 'max:1000'],
            'merchant_credentials.api_secret' => ['nullable', 'string', 'max:1000'],
        ]);
        $setting = $this->setting($establishment);
        $credentials = array_merge(
            $setting->merchant_credentials ?? [],
            array_filter($validated['merchant_credentials'] ?? [], fn ($value): bool => filled($value)),
        );
        if ($validated['settlement_mode'] === 'MARCHAND_ETABLISSEMENT' && count($credentials) < 3) {
            throw ValidationException::withMessages(['merchant_credentials' => ['Le mode marchand établissement exige un identifiant, une clé API et un secret.']]);
        }

        $setting->update([
            'settlement_mode' => $validated['settlement_mode'],
            'merchant_credentials' => $credentials === [] ? null : $credentials,
        ]);

        return response()->json(['data' => $this->payload($setting->fresh())]);
    }

    public function transactions(Establishment $establishment): JsonResponse
    {
        $items = $establishment->schoolFeeMobileTransactions()
            ->with(['enrollment.student', 'receipt'])
            ->latest('id')
            ->limit(250)
            ->get();
        $remittanceRows = $establishment->schoolFeeMobileTransactions()
            ->where('settlement_mode', 'COLLECTE_BOTANGI')
            ->where('status', 'CONFIRMEE')
            ->where('remittance_status', 'A_REVERSER')
            ->selectRaw('currency, SUM(amount) as amount')
            ->groupBy('currency')
            ->get()
            ->keyBy('currency');

        return response()->json([
            'data' => $items->map(fn (SchoolFeeMobileTransaction $item): array => [
                'id' => (string) $item->getKey(),
                'reference' => $item->reference,
                'student_name' => trim(implode(' ', array_filter([$item->enrollment?->student?->last_name, $item->enrollment?->student?->post_name, $item->enrollment?->student?->first_name]))),
                'matricule' => $item->enrollment?->student?->matricule,
                'operator' => $item->operator,
                'payer_phone' => $item->payer_phone,
                'amount' => (float) $item->amount,
                'currency' => $item->currency,
                'settlement_mode' => $item->settlement_mode,
                'status' => $item->status,
                'remittance_status' => $item->remittance_status,
                'receipt_no' => $item->receipt?->receipt_no,
                'created_at' => $item->created_at?->toISOString(),
                'confirmed_at' => $item->confirmed_at?->toISOString(),
            ])->values(),
            'remittance_balance' => [
                'USD' => (float) ($remittanceRows->get('USD')?->amount ?? 0),
                'CDF' => (float) ($remittanceRows->get('CDF')?->amount ?? 0),
            ],
        ]);
    }

    private function setting(Establishment $establishment): SchoolFeeMobilePaymentSetting
    {
        return $establishment->schoolFeeMobilePaymentSetting()->firstOrCreate([], [
            'settlement_mode' => 'COLLECTE_BOTANGI',
            'gateway_driver' => config('services.school_fee_payment.driver', 'fake'),
        ]);
    }

    /** @return array<string, mixed> */
    private function payload(SchoolFeeMobilePaymentSetting $setting): array
    {
        return [
            'settlement_mode' => $setting->settlement_mode,
            'gateway_driver' => $setting->gateway_driver,
            'has_merchant_credentials' => count($setting->merchant_credentials ?? []) >= 3,
        ];
    }
}
