<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Derogation;
use App\Models\Guardian;
use App\Models\Student;
use App\Models\StudentEnrollment;
use App\Services\DocumentVerificationToken;
use App\Services\FinancialDerogationService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Illuminate\Validation\Rule;

class GuardianDerogationController extends Controller
{
    public function index(Request $request, FinancialDerogationService $service): JsonResponse
    {
        $service->expireApproved();
        $items = $this->ownedQuery($request)
            ->with(['enrollment.student.establishment.schoolProfiles', 'schoolYear', 'reviewer'])
            ->latest('id')
            ->get();

        return response()->json(['data' => $items->map(fn (Derogation $item): array => $this->payload($item))->values()]);
    }

    public function store(Request $request, Student $student): JsonResponse
    {
        $guardian = Guardian::query()->where('user_id', $request->user()->getAuthIdentifier())->firstOrFail();
        abort_unless($guardian->students()->whereKey($student->getKey())->exists(), 404);

        $validated = $request->validate([
            'subject' => ['required', Rule::in(Derogation::SUBJECTS)],
            'reason' => ['required', 'string', 'min:10', 'max:3000'],
            'promised_payment_date' => ['nullable', 'date', 'after_or_equal:today'],
            'attachment' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:5120'],
        ]);

        $enrollment = StudentEnrollment::query()
            ->where('establishment_id', $student->establishment_id)
            ->where('student_id', $student->getKey())
            ->where('is_current', true)
            ->whereHas('schoolYear', fn (Builder $query): Builder => $query->where('is_current', true))
            ->firstOrFail();
        $attachmentPath = $request->file('attachment')?->store('derogations/'.$student->establishment_id, 'local');
        $item = Derogation::query()->create([
            'establishment_id' => $student->establishment_id,
            'school_year_id' => $enrollment->school_year_id,
            'student_enrollment_id' => $enrollment->getKey(),
            'requester_user_id' => $request->user()->getAuthIdentifier(),
            'request_channel' => 'APP_PARENT',
            'subject' => $validated['subject'],
            'reason' => trim($validated['reason']),
            'attachment_path' => $attachmentPath,
            'promised_payment_date' => $validated['promised_payment_date'] ?? null,
            'status' => 'EN_ATTENTE',
        ]);

        return response()->json(['data' => $this->payload($item->load(['enrollment.student.establishment.schoolProfiles', 'schoolYear', 'reviewer']))], 201);
    }

    public function ticket(Request $request, Derogation $derogation, FinancialDerogationService $service, DocumentVerificationToken $verificationTokens): JsonResponse
    {
        $item = $this->ownedQuery($request)->whereKey($derogation->getKey())->with(['enrollment.student.establishment.schoolProfiles', 'schoolYear'])->firstOrFail();
        abort_unless($item->status === 'APPROUVEE' && $service->activeFor($item->enrollment)->contains('id', $item->getKey()), 404);

        return response()->json([
            'data' => [
                ...$this->payload($item),
                'verification_path' => URL::signedRoute('api.v1.documents.verify', ['type' => 'derogation', 'document' => $item->getKey()], null, false),
                'verification_token' => $verificationTokens->create('derogation', (int) $item->getKey()),
            ],
        ]);
    }

    public function attachment(Request $request, Derogation $derogation): mixed
    {
        $item = $this->ownedQuery($request)->whereKey($derogation->getKey())->firstOrFail();
        abort_if($item->attachment_path === null, 404);

        return Storage::disk('local')->download($item->attachment_path);
    }

    private function ownedQuery(Request $request): Builder
    {
        $guardian = Guardian::query()->where('user_id', $request->user()->getAuthIdentifier())->firstOrFail();
        $studentIds = $guardian->students()->select('students.id');
        $enrollmentIds = StudentEnrollment::query()->whereIn('student_id', $studentIds)->select('id');

        return Derogation::query()
            ->where('requester_user_id', $request->user()->getAuthIdentifier())
            ->whereIn('student_enrollment_id', $enrollmentIds);
    }

    /** @return array<string, mixed> */
    private function payload(Derogation $item): array
    {
        return [
            'id' => (string) $item->getKey(),
            'student_id' => (string) $item->enrollment?->student_id,
            'student_name' => trim(implode(' ', array_filter([$item->enrollment?->student?->last_name, $item->enrollment?->student?->post_name, $item->enrollment?->student?->first_name]))),
            'school_id' => (string) $item->establishment_id,
            'school_name' => $item->enrollment?->student?->establishment?->name ?? '',
            'school_logo_url' => $item->enrollment?->student?->establishment?->logo_url,
            'school_motto' => $item->enrollment?->student?->establishment?->motto,
            'school_education_authority' => $item->enrollment?->student?->establishment?->education_authority,
            'school_management_network' => $item->enrollment?->student?->establishment?->schoolProfiles?->first()?->management_network,
            'school_address' => $item->enrollment?->student?->establishment?->address,
            'school_approval_number' => $item->enrollment?->student?->establishment?->approval_number,
            'school_secope_number' => $item->enrollment?->student?->establishment?->secope_number,
            'school_director_name' => $item->enrollment?->student?->establishment?->directeur_nom ?: $item->enrollment?->student?->establishment?->director?->name,
            'school_phone' => $item->enrollment?->student?->establishment?->telephone,
            'school_email' => $item->enrollment?->student?->establishment?->email,
            'school_proved_sous_division' => $item->enrollment?->student?->establishment?->proved_sous_division,
            'school_statut_tutelle' => $item->enrollment?->student?->establishment?->statut_tutelle,
            'school_zone_sante' => $item->enrollment?->student?->establishment?->zone_sante,
            'school_cachet_signature_url' => $item->enrollment?->student?->establishment?->cachet_signature_url,
            'school_year_id' => (string) $item->school_year_id,
            'school_year_label' => $item->schoolYear?->label ?? '',
            'request_channel' => $item->request_channel,
            'subject' => $item->subject,
            'reason' => $item->reason,
            'promised_payment_date' => $item->promised_payment_date?->toDateString(),
            'approved_expiry_date' => $item->approved_expiry_date?->toDateString(),
            'status' => $item->status,
            'reviewed_at' => $item->reviewed_at?->toISOString(),
            'reviewer' => $item->reviewer?->name,
            'decision_comment' => $item->decision_comment,
            'has_attachment' => $item->attachment_path !== null,
            'created_at' => $item->created_at?->toISOString(),
        ];
    }
}
