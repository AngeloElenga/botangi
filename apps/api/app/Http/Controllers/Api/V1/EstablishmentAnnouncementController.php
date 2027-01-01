<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AcademicStructureNode;
use App\Models\Classroom;
use App\Models\Establishment;
use App\Models\Guardian;
use App\Models\SchoolAnnouncement;
use App\Models\SchoolYear;
use App\Models\StaffMember;
use App\Models\StudentEnrollment;
use App\Sms\SmsGateway;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class EstablishmentAnnouncementController extends Controller
{
    public function targets(Establishment $establishment): JsonResponse
    {
        $schoolYear = $establishment->schoolYears()->where('is_current', true)->first();
        if (! $schoolYear instanceof SchoolYear) {
            return response()->json(['data' => ['cycles' => [], 'options' => [], 'classrooms' => []]]);
        }

        $nodes = $schoolYear->structureNodes()
            ->where('is_active', true)
            ->orderBy('position')
            ->orderBy('label')
            ->get();
        $classrooms = $schoolYear->classrooms()
            ->with('academicStructureNode.parent.parent.parent.parent')
            ->orderBy('academic_structure_node_id')
            ->orderBy('division')
            ->get();

        return response()->json([
            'data' => [
                'cycles' => $nodes->where('kind', 'cycle')->values()->map(fn (AcademicStructureNode $node): array => [
                    'id' => (string) $node->getKey(), 'label' => $node->label,
                ]),
                'options' => $nodes->whereIn('kind', ['section', 'option', 'filiere'])->values()->map(fn (AcademicStructureNode $node): array => [
                    'id' => (string) $node->getKey(), 'label' => $node->label, 'kind' => $node->kind,
                ]),
                'classrooms' => $classrooms->map(fn (Classroom $classroom): array => [
                    'id' => (string) $classroom->getKey(),
                    'full_name' => $classroom->full_name,
                    'group_label' => $classroom->group_label,
                ])->values(),
            ],
        ]);
    }

    public function index(Establishment $establishment): JsonResponse
    {
        $announcements = $establishment->announcements()
            ->with(['author', 'establishment'])
            ->latest('published_at')
            ->get();

        return response()->json([
            'data' => $announcements->map(fn (SchoolAnnouncement $announcement): array => $this->payload($announcement))->values(),
        ]);
    }

    public function store(Request $request, Establishment $establishment): JsonResponse
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'min:3', 'max:160'],
            'body' => ['required', 'string', 'min:10', 'max:10000'],
            'audience' => ['required', Rule::in(['tous', 'parents', 'enseignants', 'personnel'])],
            'target_type' => ['nullable', Rule::in(['school', 'cycle', 'option', 'classroom'])],
            'target_ids' => ['nullable', 'array'],
            'target_ids.*' => ['required', 'integer', 'distinct'],
            'channels' => ['required', 'array', 'min:1'],
            'channels.*' => ['required', 'distinct', Rule::in(['in_app', 'sms'])],
        ]);

        $targetType = $validated['target_type'] ?? 'school';
        $targetIds = array_values(array_map('intval', $validated['target_ids'] ?? []));
        $this->validateTarget($establishment, $targetType, $targetIds);

        $announcement = $establishment->announcements()->create([
            'author_user_id' => $request->user()->getAuthIdentifier(),
            'title' => trim($validated['title']),
            'body' => trim($validated['body']),
            'audience' => $validated['audience'],
            'target_type' => $targetType,
            'target_ids' => $targetIds,
            'channels' => $validated['channels'],
            'published_at' => now('Africa/Kinshasa'),
        ])->load('author');

        $delivery = null;
        if (in_array('sms', $validated['channels'], true)) {
            try {
                $delivery = $this->sendSms($establishment, $validated['audience'], $announcement->body, app(SmsGateway::class), $targetType, $targetIds);
            } catch (\Throwable $exception) {
                report($exception);
                $delivery = [
                    'channel' => 'sms',
                    'recipients' => 0,
                    'sent' => 0,
                    'failed' => 0,
                    'limited' => 0,
                    'simulated' => false,
                    'error' => 'provider_unavailable',
                ];
            }
        }

        return response()->json([
            'data' => $this->payload($announcement),
            'delivery' => $delivery,
        ], 201);
    }

    /** @return array{id: string, school_id: string, school_name: string, title: string, body: string, audience: string, channels: array, published_at: string|null, author: string} */
    private function payload(SchoolAnnouncement $announcement): array
    {
        return [
            'id' => (string) $announcement->getKey(),
            'school_id' => (string) $announcement->establishment_id,
            'school_name' => $announcement->establishment?->name ?? '',
            'title' => $announcement->title,
            'body' => $announcement->body,
            'audience' => $announcement->audience,
            'target_type' => $announcement->target_type ?? 'school',
            'target_ids' => $announcement->target_ids ?? [],
            'channels' => $announcement->channels ?? [],
            'published_at' => $announcement->published_at?->toISOString(),
            'author' => $announcement->author?->name ?? 'Administration',
        ];
    }

    /** @param list<int> $targetIds */
    private function validateTarget(Establishment $establishment, string $targetType, array $targetIds): void
    {
        if ($targetType === 'school') {
            if ($targetIds !== []) {
                throw ValidationException::withMessages(['target_ids' => ['Aucun élément ne doit être sélectionné pour toute l’école.']]);
            }

            return;
        }

        if ($targetIds === []) {
            throw ValidationException::withMessages(['target_ids' => ['Choisissez au moins un élément pour ce ciblage.']]);
        }

        $schoolYear = $establishment->schoolYears()->where('is_current', true)->first();
        if (! $schoolYear instanceof SchoolYear) {
            throw ValidationException::withMessages(['target_ids' => ['Aucune année scolaire active ne permet de vérifier ce ciblage.']]);
        }

        $count = $targetType === 'classroom'
            ? $schoolYear->classrooms()->whereIn('id', $targetIds)->count()
            : $schoolYear->structureNodes()
                ->where('is_active', true)
                ->whereIn('id', $targetIds)
                ->whereIn('kind', $targetType === 'cycle' ? ['cycle'] : ['section', 'option', 'filiere'])
                ->count();

        if ($count !== count($targetIds)) {
            throw ValidationException::withMessages(['target_ids' => ['Un élément choisi ne fait pas partie de l’année active de cet établissement.']]);
        }
    }

    /** @return array{channel: string, recipients: int, sent: int, failed: int, limited: int, simulated: bool} */
    private function sendSms(Establishment $establishment, string $audience, string $body, SmsGateway $sms, string $targetType, array $targetIds): array
    {
        $phones = collect();

        if (in_array($audience, ['tous', 'parents'], true)) {
            $studentIds = $this->studentIdsForTarget($establishment, $targetType, $targetIds);
            $phones = $phones->merge(Guardian::query()
                ->whereNotNull('phone')
                ->whereHas('students', fn ($query) => $query->where('establishment_id', $establishment->getKey())->whereIn('students.id', $studentIds))
                ->pluck('phone'));
        }

        if (in_array($audience, ['tous', 'enseignants', 'personnel'], true)) {
            $staff = StaffMember::query()
                ->where('establishment_id', $establishment->getKey())
                ->where('status', '!=', 'parti')
                ->whereNotNull('phone');

            if ($audience === 'enseignants') {
                $staff->whereHas('staffFunction', fn ($query) => $query->where('category', 'enseignant'));
            }

            $phones = $phones->merge($staff->pluck('phone'));
        }

        $recipients = $phones->map(fn ($phone): string => trim((string) $phone))
            ->filter(fn (string $phone): bool => preg_match('/^\+[1-9][0-9]{7,14}$/', $phone) === 1)
            ->unique()
            ->values();
        $sent = 0;
        $failed = 0;
        $limited = 0;
        $dailyCap = max(1, (int) config('services.sms.daily_cap', 500));

        foreach ($recipients as $phone) {
            if (RateLimiter::tooManyAttempts('botangi:sms:daily', $dailyCap)) {
                $limited++;

                continue;
            }

            try {
                $result = $sms->send($phone, 'BOTANGI · '.$establishment->name.' : '.$body);
                if ($result['status'] === 'sent') {
                    $sent++;
                    RateLimiter::hit('botangi:sms:daily', 86400);
                } else {
                    $failed++;
                }
            } catch (\Throwable $exception) {
                $failed++;
                report($exception);
                Log::warning('Échec d’envoi SMS de communiqué', [
                    'establishment_id' => $establishment->getKey(),
                    'error' => $exception->getMessage(),
                ]);
            }
        }

        return [
            'channel' => 'sms',
            'recipients' => $recipients->count(),
            'sent' => $sent,
            'failed' => $failed,
            'limited' => $limited,
            'simulated' => config('services.sms.driver') === 'fake',
        ];
    }

    /** @param list<int> $targetIds @return list<int> */
    private function studentIdsForTarget(Establishment $establishment, string $targetType, array $targetIds): array
    {
        $schoolYear = $establishment->schoolYears()->where('is_current', true)->first();
        if (! $schoolYear instanceof SchoolYear) {
            return [];
        }

        $enrollments = StudentEnrollment::query()
            ->where('establishment_id', $establishment->getKey())
            ->where('school_year_id', $schoolYear->getKey())
            ->where('is_current', true)
            ->whereHas('student', fn ($query) => $query->where('status', 'actif'))
            ->with('classroom.academicStructureNode.parent.parent.parent.parent.parent.parent')
            ->get();

        return $enrollments
            ->filter(function (StudentEnrollment $enrollment) use ($targetType, $targetIds): bool {
                if ($targetType === 'school') {
                    return true;
                }
                if ($targetType === 'classroom') {
                    return in_array((int) $enrollment->classroom_id, $targetIds, true);
                }

                $node = $enrollment->classroom?->academicStructureNode;
                $visited = [];
                for ($depth = 0; $node !== null && $depth < 12; $depth++) {
                    if (isset($visited[$node->getKey()])) {
                        break;
                    }
                    $visited[$node->getKey()] = true;
                    $matchesKind = $targetType === 'cycle'
                        ? $node->kind === 'cycle'
                        : in_array($node->kind, ['section', 'option', 'filiere'], true);
                    if ($matchesKind && in_array((int) $node->getKey(), $targetIds, true)) {
                        return true;
                    }
                    $node = $node->parent;
                }

                return false;
            })
            ->pluck('student_id')
            ->map(fn ($id): int => (int) $id)
            ->unique()
            ->values()
            ->all();
    }
}