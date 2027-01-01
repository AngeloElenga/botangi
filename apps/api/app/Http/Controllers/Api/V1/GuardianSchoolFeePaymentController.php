<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Guardian;
use App\Models\SchoolFeeMobileTransaction;
use App\Models\Student;
use App\Models\StudentEnrollment;
use App\Services\DocumentVerificationToken;
use App\Services\SchoolFeePaymentService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;

class GuardianSchoolFeePaymentController extends Controller
{
    public function initiate(Request $request, Student $student, SchoolFeePaymentService $service): JsonResponse
    {
        $guardian = Guardian::query()->where('user_id', $request->user()->getAuthIdentifier())->firstOrFail();
        abort_unless($guardian->students()->whereKey($student->getKey())->exists(), 404);

        $validated = $request->validate([
            'operator' => ['required', Rule::in(SchoolFeeMobileTransaction::OPERATORS)],
            'payer_phone' => ['required', 'string', 'regex:/^\+?[0-9 ()-]{9,20}$/'],
            'currency' => ['required', Rule::in(['USD', 'CDF'])],
            'idempotency_key' => ['required', 'uuid'],
            'allocations' => ['required', 'array', 'min:1', 'max:30'],
            'allocations.*.charge_id' => ['required', 'integer', 'distinct'],
            'allocations.*.amount_applied' => ['required', 'numeric', 'gt:0', 'max:999999999999.99', 'regex:/^\d{1,12}(?:\.\d{1,2})?$/'],
        ]);
        $enrollment = StudentEnrollment::query()
            ->where('establishment_id', $student->establishment_id)
            ->where('student_id', $student->getKey())
            ->where('is_current', true)
            ->whereHas('schoolYear', fn (Builder $query): Builder => $query->where('is_current', true))
            ->firstOrFail();

        $transaction = $service->initiate(
            $enrollment,
            $request->user(),
            $validated['operator'],
            $validated['payer_phone'],
            $validated['currency'],
            $validated['allocations'],
            $validated['idempotency_key'],
        );

        return response()->json(['data' => $this->payload($transaction)], $transaction->wasRecentlyCreated ? Response::HTTP_CREATED : Response::HTTP_OK);
    }

    public function show(Request $request, SchoolFeeMobileTransaction $transaction): JsonResponse
    {
        $item = $this->ownedQuery($request)->whereKey($transaction->getKey())->with(['enrollment.student.establishment', 'receipt'])->firstOrFail();

        return response()->json(['data' => $this->payload($item)]);
    }

    public function simulate(Request $request, SchoolFeeMobileTransaction $transaction, SchoolFeePaymentService $service): JsonResponse
    {
        $item = $this->ownedQuery($request)->whereKey($transaction->getKey())->firstOrFail();
        abort_unless($item->gateway_driver === 'fake' && app()->environment(['local', 'testing']), 404);
        $validated = $request->validate(['outcome' => ['required', Rule::in(['success', 'failure'])]]);
        $result = $validated['outcome'] === 'success'
            ? $service->confirm($item, $request->user())
            : $service->fail($item, 'Paiement simulé annulé par le parent.');

        return response()->json(['data' => $this->payload($result->fresh(['enrollment.student.establishment', 'receipt']))]);
    }

    public function receipt(Request $request, SchoolFeeMobileTransaction $transaction, DocumentVerificationToken $verificationTokens): mixed
    {
        $format = $request->validate(['format' => ['sometimes', Rule::in(['thermal', 'a4', 'a5'])]])['format'] ?? 'thermal';
        $item = $this->ownedQuery($request)->whereKey($transaction->getKey())->where('status', 'CONFIRMEE')->with('receipt')->firstOrFail();
        $payment = $item->receipt?->load(['establishment', 'student.enrollments.classroom.academicStructureNode.parent.parent.parent.parent.parent', 'schoolFee', 'cashbox', 'allocations.charge.schoolFee']);
        abort_unless($payment !== null, 404);

        return response()->view('school-payment-receipt', [
            'payment' => $payment,
            'format' => $format,
            'verificationToken' => $verificationTokens->create('receipt', (int) $payment->getKey()),
        ]);
    }

    private function ownedQuery(Request $request): Builder
    {
        $guardian = Guardian::query()->where('user_id', $request->user()->getAuthIdentifier())->firstOrFail();
        $studentIds = $guardian->students()->select('students.id');

        return SchoolFeeMobileTransaction::query()
            ->where('parent_user_id', $request->user()->getAuthIdentifier())
            ->whereHas('enrollment', fn (Builder $query): Builder => $query->whereIn('student_id', $studentIds));
    }

    /** @return array<string, mixed> */
    private function payload(SchoolFeeMobileTransaction $transaction): array
    {
        return [
            'id' => (string) $transaction->getKey(),
            'reference' => $transaction->reference,
            'student_id' => (string) $transaction->enrollment?->student_id,
            'student_name' => trim(implode(' ', array_filter([$transaction->enrollment?->student?->last_name, $transaction->enrollment?->student?->post_name, $transaction->enrollment?->student?->first_name]))),
            'school_id' => (string) $transaction->establishment_id,
            'school_name' => $transaction->enrollment?->student?->establishment?->name ?? '',
            'school_logo_url' => $transaction->enrollment?->student?->establishment?->logo_url,
            'operator' => $transaction->operator,
            'payer_phone' => $transaction->payer_phone,
            'amount' => (float) $transaction->amount,
            'currency' => $transaction->currency,
            'settlement_mode' => $transaction->settlement_mode,
            'status' => $transaction->status,
            'gateway_driver' => $transaction->gateway_driver,
            'gateway_transaction_id' => $transaction->gateway_transaction_id,
            'receipt_id' => $transaction->receipt_id === null ? null : (string) $transaction->receipt_id,
            'receipt_no' => $transaction->receipt?->receipt_no,
            'exchange_rate' => $transaction->exchange_rate === null ? null : (float) $transaction->exchange_rate,
            'exchange_rate_date' => $transaction->exchange_rate_date?->toDateString(),
            'failure_reason' => $transaction->failure_reason,
            'confirmed_at' => $transaction->confirmed_at?->toISOString(),
            'allocations' => $transaction->allocation_payload['allocations'] ?? [],
            'can_simulate' => $transaction->gateway_driver === 'fake' && app()->environment(['local', 'testing']),
        ];
    }
}
