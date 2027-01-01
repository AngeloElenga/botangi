<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Derogation;
use App\Models\ExpensePayment;
use App\Models\StudentFeePayment;
use App\Services\DocumentVerificationToken;
use Illuminate\Http\JsonResponse;

class DocumentVerificationController extends Controller
{
    public function __invoke(string $type, int $document): JsonResponse
    {
        return match ($type) {
            'receipt' => $this->receipt($document),
            'derogation' => $this->derogation($document),
            'expense_payment' => $this->expensePayment($document),
            default => abort(404),
        };
    }

    public function byToken(string $token, DocumentVerificationToken $tokens): JsonResponse
    {
        $document = $tokens->resolve($token);
        abort_unless($document !== null, 404);

        return match ($document['type']) {
            'receipt' => $this->receipt($document['document_id']),
            'derogation' => $this->derogation($document['document_id']),
            'expense_payment' => $this->expensePayment($document['document_id']),
            default => abort(404),
        };
    }

    private function receipt(int $document): JsonResponse
    {
        $payment = StudentFeePayment::query()
            ->with(['establishment', 'student'])
            ->findOrFail($document);

        return response()->json(['data' => [
            'authentic' => true,
            'document_type' => 'RECU_SCOLAIRE',
            'reference' => $payment->receipt_no,
            'establishment_name' => $payment->establishment->name,
            'status' => $payment->status === 'valide' ? 'VALIDE' : 'ANNULE',
            'issued_at' => $payment->paid_at?->toISOString(),
            'student_name' => $payment->student_name_snapshot ?: trim(implode(' ', array_filter([$payment->student?->last_name, $payment->student?->post_name, $payment->student?->first_name]))),
            'student_matricule' => $payment->student_matricule_snapshot ?: $payment->student?->matricule,
            'amount' => (float) $payment->amount_received,
            'currency' => $payment->currency_received,
        ]]);
    }

    private function derogation(int $document): JsonResponse
    {
        $derogation = Derogation::query()
            ->with(['establishment', 'enrollment.student'])
            ->findOrFail($document);
        $status = $derogation->status;
        if ($status === 'APPROUVEE'
            && $derogation->approved_expiry_date !== null
            && $derogation->approved_expiry_date->lt(now('Africa/Kinshasa')->startOfDay())) {
            $status = 'EXPIREE';
        }

        return response()->json(['data' => [
            'authentic' => true,
            'document_type' => 'DEROGATION',
            'reference' => 'DER-'.str_pad((string) $derogation->getKey(), 6, '0', STR_PAD_LEFT),
            'establishment_name' => $derogation->establishment->name,
            'status' => $status,
            'issued_at' => $derogation->reviewed_at?->toISOString() ?? $derogation->created_at?->toISOString(),
            'student_name' => trim(implode(' ', array_filter([
                $derogation->enrollment?->student?->last_name,
                $derogation->enrollment?->student?->post_name,
                $derogation->enrollment?->student?->first_name,
            ]))),
            'student_matricule' => $derogation->enrollment?->student?->matricule,
            'valid_until' => $derogation->approved_expiry_date?->toDateString(),
        ]]);
    }

    private function expensePayment(int $document): JsonResponse
    {
        $payment = ExpensePayment::query()
            ->with(['expense.establishment', 'cashbox', 'cashMovement'])
            ->findOrFail($document);
        abort_unless(
            $payment->cashMovement?->status === 'valide' && $payment->cashMovement->direction === 'sortie',
            404,
        );

        return response()->json(['data' => [
            'authentic' => true,
            'document_type' => 'BON_SORTIE_CAISSE',
            'reference' => 'BS-'.str_pad((string) $payment->getKey(), 6, '0', STR_PAD_LEFT),
            'establishment_name' => $payment->expense->establishment->name,
            'status' => 'VALIDE',
            'issued_at' => $payment->paid_at?->toISOString(),
            'beneficiary_name' => $payment->expense->beneficiary,
            'description' => $payment->expense->description,
            'amount' => (float) $payment->amount_received,
            'currency' => $payment->currency_received,
            'amount_applied' => (float) $payment->amount_applied,
            'currency_applied' => $payment->currency_applied,
            'cashbox_name' => $payment->cashbox->name,
        ]]);
    }
}
