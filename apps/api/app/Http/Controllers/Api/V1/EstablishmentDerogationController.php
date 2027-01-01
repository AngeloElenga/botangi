<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Derogation;
use App\Models\Establishment;
use App\Services\FinancialDerogationService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class EstablishmentDerogationController extends Controller
{
    public function index(Establishment $establishment, FinancialDerogationService $service): JsonResponse
    {
        $service->expireApproved();
        $items = $establishment->derogations()
            ->with(['enrollment.student', 'schoolYear', 'requester', 'reviewer'])
            ->latest('id')
            ->get();

        return response()->json(['data' => $items->map(fn (Derogation $item): array => $this->payload($item))->values()]);
    }

    public function storeManual(Request $request, Establishment $establishment): JsonResponse
    {
        $validated = $request->validate([
            'student_id' => ['required', 'integer'],
            'request_channel' => ['required', Rule::in(['GUICHET_PHYSIQUE', 'COURRIER_PAPIER', 'TELEPHONE'])],
            'subject' => ['required', Rule::in(Derogation::SUBJECTS)],
            'reason' => ['required', 'string', 'min:10', 'max:3000'],
            'promised_payment_date' => ['nullable', 'date'],
            'approved_expiry_date' => ['nullable', 'date', 'after_or_equal:today'],
            'decision_comment' => ['nullable', 'string', 'max:1000'],
        ]);
        $enrollment = $establishment->studentEnrollments()->where('student_id', $validated['student_id'])->where('is_current', true)
            ->whereHas('schoolYear', fn (Builder $query): Builder => $query->where('is_current', true))->firstOrFail();

        $item = $establishment->derogations()->create([
            'school_year_id' => $enrollment->school_year_id,
            'student_enrollment_id' => $enrollment->getKey(),
            'request_channel' => $validated['request_channel'],
            'subject' => $validated['subject'],
            'reason' => trim($validated['reason']),
            'promised_payment_date' => $validated['promised_payment_date'] ?? null,
            'approved_expiry_date' => $validated['approved_expiry_date'] ?? null,
            'status' => 'APPROUVEE',
            'reviewed_by_user_id' => $request->user()->getAuthIdentifier(),
            'reviewed_at' => now('Africa/Kinshasa'),
            'decision_comment' => $validated['decision_comment'] ?? null,
        ]);

        return response()->json(['data' => $this->payload($item->load(['enrollment.student', 'schoolYear', 'requester', 'reviewer']))], 201);
    }

    public function approve(Request $request, Establishment $establishment, Derogation $derogation): JsonResponse
    {
        $item = $this->scoped($establishment, $derogation);
        if ($item->status !== 'EN_ATTENTE') {
            throw ValidationException::withMessages(['derogation' => ['Seules les demandes en attente peuvent être approuvées.']]);
        }
        $validated = $request->validate([
            'approved_expiry_date' => ['nullable', 'date', 'after_or_equal:today'],
            'decision_comment' => ['nullable', 'string', 'max:1000'],
        ]);
        $item->update([
            'status' => 'APPROUVEE',
            'approved_expiry_date' => $validated['approved_expiry_date'] ?? null,
            'reviewed_by_user_id' => $request->user()->getAuthIdentifier(),
            'reviewed_at' => now('Africa/Kinshasa'),
            'decision_comment' => $validated['decision_comment'] ?? null,
        ]);

        return response()->json(['data' => $this->payload($item->fresh(['enrollment.student', 'schoolYear', 'requester', 'reviewer']))]);
    }

    public function reject(Request $request, Establishment $establishment, Derogation $derogation): JsonResponse
    {
        $item = $this->scoped($establishment, $derogation);
        if ($item->status !== 'EN_ATTENTE') {
            throw ValidationException::withMessages(['derogation' => ['Seules les demandes en attente peuvent être refusées.']]);
        }
        $validated = $request->validate(['decision_comment' => ['required', 'string', 'min:3', 'max:1000']]);
        $item->update([
            'status' => 'REFUSEE',
            'reviewed_by_user_id' => $request->user()->getAuthIdentifier(),
            'reviewed_at' => now('Africa/Kinshasa'),
            'decision_comment' => trim($validated['decision_comment']),
        ]);

        return response()->json(['data' => $this->payload($item->fresh(['enrollment.student', 'schoolYear', 'requester', 'reviewer']))]);
    }

    public function verify(Derogation $derogation, FinancialDerogationService $service): JsonResponse
    {
        $service->expireApproved();
        $item = $derogation->load(['enrollment.student', 'establishment']);

        return response()->json(['data' => [
            'reference' => 'DER-'.str_pad((string) $item->getKey(), 6, '0', STR_PAD_LEFT),
            'school_name' => $item->establishment->name,
            'student_matricule' => $item->enrollment?->student?->matricule,
            'subject' => $item->subject,
            'status' => $item->status,
            'approved_expiry_date' => $item->approved_expiry_date?->toDateString(),
        ]]);
    }

    private function scoped(Establishment $establishment, Derogation $derogation): Derogation
    {
        abort_unless((int) $derogation->establishment_id === (int) $establishment->getKey(), 404);

        return $derogation;
    }

    /** @return array<string, mixed> */
    private function payload(Derogation $item): array
    {
        return [
            'id' => (string) $item->getKey(),
            'student_enrollment_id' => (string) $item->student_enrollment_id,
            'student_id' => (string) $item->enrollment?->student_id,
            'student_name' => trim(implode(' ', array_filter([$item->enrollment?->student?->last_name, $item->enrollment?->student?->post_name, $item->enrollment?->student?->first_name]))),
            'student_matricule' => $item->enrollment?->student?->matricule,
            'requester' => $item->requester?->name,
            'request_channel' => $item->request_channel,
            'subject' => $item->subject,
            'reason' => $item->reason,
            'promised_payment_date' => $item->promised_payment_date?->toDateString(),
            'approved_expiry_date' => $item->approved_expiry_date?->toDateString(),
            'status' => $item->status,
            'reviewer' => $item->reviewer?->name,
            'reviewed_at' => $item->reviewed_at?->toISOString(),
            'decision_comment' => $item->decision_comment,
            'created_at' => $item->created_at?->toISOString(),
        ];
    }
}
