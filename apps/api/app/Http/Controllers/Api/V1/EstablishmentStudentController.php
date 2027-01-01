<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\ApplySchoolFeesToEnrollmentAction;
use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\StudentResource;
use App\Models\Classroom;
use App\Models\Establishment;
use App\Models\Guardian;
use App\Models\Role;
use App\Models\SchoolYear;
use App\Models\StaffMember;
use App\Models\Student;
use App\Models\StudentAttendance;
use App\Models\StudentEnrollment;
use App\Models\StudentMatriculeCounter;
use App\Models\StudentStatusChange;
use App\Models\User;
use App\Services\PhoneInvitationService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

class EstablishmentStudentController extends Controller
{
    public function index(Establishment $establishment): AnonymousResourceCollection
    {
        $currentYearId = $establishment->schoolYears()->where('is_current', true)->value('id');
        $students = $establishment->students()
            ->with(['guardians', 'enrollments.classroom.academicStructureNode.parent.parent.parent.parent'])
            ->orderBy('last_name')
            ->orderBy('first_name')
            ->get();

        $students->each(function (Student $student) use ($currentYearId): void {
            $this->attachCurrentEnrollment($student, $currentYearId);
        });

        return StudentResource::collection($students);
    }

    public function store(Request $request, Establishment $establishment, ApplySchoolFeesToEnrollmentAction $applySchoolFees): JsonResponse
    {
        $idempotencyKey = trim((string) $request->header('Idempotency-Key'));

        if (! Str::isUuid($idempotencyKey)) {
            throw ValidationException::withMessages([
                'idempotency_key' => ['La requête doit inclure une clé Idempotency-Key UUID.'],
            ]);
        }

        $registrationFingerprint = hash('sha256', serialize($request->all()));
        $existingRegistration = $establishment->students()
            ->where('registration_key', $idempotencyKey)
            ->first();

        if ($existingRegistration instanceof Student) {
            $student = $this->loadIdempotentRegistration($establishment, $existingRegistration, $registrationFingerprint);

            return (new StudentResource($student))->response();
        }

        $validated = $request->validate([
            'matricule' => [
                'nullable',
                'string',
                'max:64',
                Rule::unique('students', 'matricule')->where(function (QueryBuilder $query) use ($establishment): void {
                    $query->where('establishment_id', $establishment->id);
                }),
            ],
            'numero_officiel_etat' => ['nullable', 'string', 'max:64'],
            'last_name' => ['required', 'string', 'max:120'],
            'post_name' => ['nullable', 'string', 'max:120'],
            'first_name' => ['required', 'string', 'max:120'],
            'gender' => ['required', Rule::in(['M', 'F'])],
            'birth_date' => ['required', 'date', 'before_or_equal:today'],
            'birth_place' => ['nullable', 'string', 'max:255'],
            'address' => ['nullable', 'string', 'max:255'],
            'class_id' => ['required', 'integer'],
            'guardian.existing_parent_id' => ['nullable', 'string', 'max:64'],
            'guardian.existing_id' => ['nullable', 'integer', 'exists:guardians,id'],
            'guardian.existing_user_id' => ['nullable', 'integer', 'exists:users,id'],
            'guardian.existing_guardian_id' => ['nullable', 'integer', 'exists:guardians,id'],
            'guardian.full_name' => ['required_without_all:guardian.existing_parent_id,guardian.existing_id,guardian.existing_user_id,guardian.existing_guardian_id', 'nullable', 'string', 'max:255'],
            'guardian.phone' => ['required_without_all:guardian.existing_parent_id,guardian.existing_id,guardian.existing_user_id,guardian.existing_guardian_id', 'nullable', 'string', 'max:32', 'regex:/^\\+?[0-9 ]{9,15}$/'],
            'guardian.email' => ['nullable', 'email:rfc', 'max:255'],
            'guardian.relation' => ['required', Rule::in(['pere', 'mere', 'tuteur', 'autre'])],
        ]);

        [$student, $wasCreated] = DB::transaction(function () use ($applySchoolFees, $establishment, $validated, $idempotencyKey, $registrationFingerprint): array {
            $lockedEstablishment = Establishment::query()
                ->whereKey($establishment->id)
                ->lockForUpdate()
                ->firstOrFail();

            $existingRegistration = $lockedEstablishment->students()
                ->where('registration_key', $idempotencyKey)
                ->first();

            if ($existingRegistration instanceof Student) {
                return [
                    $this->loadIdempotentRegistration($lockedEstablishment, $existingRegistration, $registrationFingerprint),
                    false,
                ];
            }

            $schoolYear = $lockedEstablishment->schoolYears()
                ->where('is_current', true)
                ->lockForUpdate()
                ->first();

            if (! $schoolYear instanceof SchoolYear) {
                throw ValidationException::withMessages([
                    'school_year' => ['Définissez une année scolaire active avant d’inscrire un élève.'],
                ]);
            }

            $classroom = $schoolYear->classrooms()
                ->whereKey($validated['class_id'])
                ->lockForUpdate()
                ->first();

            if (! $classroom instanceof Classroom) {
                throw ValidationException::withMessages([
                    'class_id' => ['Choisissez une classe de l’année scolaire active de cet établissement.'],
                ]);
            }

            $activeEnrollmentCount = $classroom->studentEnrollments()
                ->where('school_year_id', $schoolYear->id)
                ->where('is_current', true)
                ->whereHas('student', fn (Builder $query) => $query->where('status', 'actif'))
                ->count();

            if ($activeEnrollmentCount >= $classroom->capacity) {
                throw ValidationException::withMessages([
                    'class_id' => ["La classe {$classroom->full_name} a atteint sa capacité ({$classroom->capacity})."],
                ]);
            }

            $matricule = trim((string) ($validated['matricule'] ?? ''));

            if ($matricule === '') {
                $entryYear = $this->entryYear($schoolYear);
                $prefix = $this->resolveMatriculePrefix($lockedEstablishment);
                $matricule = $this->allocateMatricule($lockedEstablishment, $entryYear, $prefix);
            } elseif ($lockedEstablishment->students()
                ->whereRaw('LOWER(matricule) = ?', [mb_strtolower($matricule)])
                ->exists()) {
                throw ValidationException::withMessages([
                    'matricule' => ['Ce matricule existe déjà dans cet établissement.'],
                ]);
            }

            $guardian = $this->resolveGuardian($validated['guardian'], $lockedEstablishment);
            $parentIsStaff = $guardian->user !== null
                && $this->currentSchoolStaffMember($guardian->user, $lockedEstablishment) !== null;
            $student = $lockedEstablishment->students()->create([
                'matricule' => $matricule,
                'registration_key' => $idempotencyKey,
                'registration_fingerprint' => $registrationFingerprint,
                'numero_officiel_etat' => $validated['numero_officiel_etat'] ?? null,
                'last_name' => mb_strtoupper(trim($validated['last_name'])),
                'post_name' => isset($validated['post_name']) ? mb_strtoupper(trim($validated['post_name'])) : null,
                'first_name' => trim($validated['first_name']),
                'gender' => $validated['gender'],
                'birth_date' => $validated['birth_date'],
                'birth_place' => isset($validated['birth_place']) ? trim($validated['birth_place']) : null,
                'address' => isset($validated['address']) ? trim($validated['address']) : null,
                'status' => 'actif',
            ]);

            $student->guardians()->attach($guardian->id, [
                'relation' => $validated['guardian']['relation'],
                'is_primary' => true,
            ]);

            $enrollment = StudentEnrollment::query()->create([
                'establishment_id' => $lockedEstablishment->id,
                'student_id' => $student->id,
                'school_year_id' => $schoolYear->id,
                'classroom_id' => $classroom->id,
                'type' => 'inscription',
                'is_current' => true,
                'parent_is_staff' => $parentIsStaff,
                'enrolled_at' => now()->toDateString(),
            ]);
            $applySchoolFees->handle($schoolYear, $enrollment->load('student'));

            $student->load('guardians');
            $student->setRelation('currentEnrollment', $enrollment->load('classroom'));

            return [$student, true];
        }, 3);

        return (new StudentResource($student))
            ->response()
            ->setStatusCode($wasCreated ? Response::HTTP_CREATED : Response::HTTP_OK);
    }

    public function update(Request $request, Establishment $establishment, Student $student): JsonResponse
    {
        abort_unless((string) $student->establishment_id === (string) $establishment->id, Response::HTTP_NOT_FOUND);

        $validated = $request->validate([
            'numero_officiel_etat' => ['sometimes', 'nullable', 'string', 'max:64'],
            'last_name' => ['sometimes', 'required', 'string', 'max:120'],
            'post_name' => ['sometimes', 'nullable', 'string', 'max:120'],
            'first_name' => ['sometimes', 'required', 'string', 'max:120'],
            'gender' => ['sometimes', 'required', Rule::in(['M', 'F'])],
            'birth_date' => ['sometimes', 'required', 'date', 'before_or_equal:today'],
            'birth_place' => ['sometimes', 'nullable', 'string', 'max:255'],
            'address' => ['sometimes', 'nullable', 'string', 'max:255'],
        ]);

        if ($validated === []) {
            throw ValidationException::withMessages([
                'student' => ['Au moins une information de l’élève doit être modifiée.'],
            ]);
        }

        $student = DB::transaction(function () use ($establishment, $validated, $student): Student {
            $lockedEstablishment = Establishment::query()
                ->whereKey($establishment->id)
                ->lockForUpdate()
                ->firstOrFail();
            $lockedStudent = $lockedEstablishment->students()
                ->whereKey($student->id)
                ->lockForUpdate()
                ->firstOrFail();

            $attributes = [];
            foreach (['numero_officiel_etat', 'gender', 'birth_date'] as $field) {
                if (array_key_exists($field, $validated)) {
                    $attributes[$field] = $validated[$field];
                }
            }
            foreach (['last_name', 'first_name'] as $field) {
                if (array_key_exists($field, $validated)) {
                    $attributes[$field] = trim($validated[$field]);
                }
            }
            if (array_key_exists('last_name', $attributes)) {
                $attributes['last_name'] = mb_strtoupper($attributes['last_name']);
            }
            if (array_key_exists('post_name', $validated)) {
                $attributes['post_name'] = $validated['post_name'] === null
                    ? null
                    : mb_strtoupper(trim($validated['post_name']));
            }
            foreach (['birth_place', 'address'] as $field) {
                if (array_key_exists($field, $validated)) {
                    $attributes[$field] = $validated[$field] === null ? null : trim($validated[$field]);
                }
            }

            $lockedStudent->update($attributes);
            $lockedStudent->load(['guardians', 'enrollments.classroom.academicStructureNode.parent.parent.parent.parent']);
            $currentYearId = $lockedEstablishment->schoolYears()->where('is_current', true)->value('id');
            $this->attachCurrentEnrollment($lockedStudent, $currentYearId);

            return $lockedStudent;
        }, 3);

        return (new StudentResource($student))->response();
    }

    private function loadIdempotentRegistration(
        Establishment $establishment,
        Student $student,
        string $registrationFingerprint,
    ): Student {
        if (! hash_equals((string) $student->registration_fingerprint, $registrationFingerprint)) {
            throw ValidationException::withMessages([
                'idempotency_key' => ['Cette clé a déjà été utilisée pour des données différentes. Rechargez le formulaire avant de recommencer.'],
            ]);
        }

        $student->load(['guardians', 'enrollments.classroom.academicStructureNode.parent.parent.parent.parent']);
        $currentYearId = $establishment->schoolYears()->where('is_current', true)->value('id');
        $this->attachCurrentEnrollment($student, $currentYearId);

        return $student;
    }

    public function changeClass(Request $request, Establishment $establishment, Student $student): JsonResponse
    {
        abort_unless((string) $student->establishment_id === (string) $establishment->id, Response::HTTP_NOT_FOUND);

        $validated = $request->validate([
            'class_id' => ['required', 'integer'],
            'note' => ['required', 'string', 'min:3', 'max:2000'],
        ]);

        $student = DB::transaction(function () use ($establishment, $student, $validated): Student {
            $lockedEstablishment = Establishment::query()
                ->whereKey($establishment->id)
                ->lockForUpdate()
                ->firstOrFail();
            $lockedStudent = $lockedEstablishment->students()
                ->whereKey($student->id)
                ->lockForUpdate()
                ->firstOrFail();
            $schoolYear = $lockedEstablishment->schoolYears()
                ->where('is_current', true)
                ->lockForUpdate()
                ->first();

            if (! $schoolYear instanceof SchoolYear) {
                throw ValidationException::withMessages([
                    'school_year' => ['Définissez une année scolaire active avant de changer la classe.'],
                ]);
            }

            if ($lockedStudent->status !== 'actif') {
                throw ValidationException::withMessages([
                    'student' => ['Seul un élève actif peut changer de classe.'],
                ]);
            }

            $currentEnrollment = $lockedStudent->enrollments()
                ->where('school_year_id', $schoolYear->id)
                ->where('is_current', true)
                ->lockForUpdate()
                ->first();

            if (! $currentEnrollment instanceof StudentEnrollment) {
                throw ValidationException::withMessages([
                    'student' => ['Cet élève n’a pas d’inscription active pour l’année scolaire courante.'],
                ]);
            }

            $classroom = $schoolYear->classrooms()
                ->whereKey($validated['class_id'])
                ->lockForUpdate()
                ->first();

            if (! $classroom instanceof Classroom) {
                throw ValidationException::withMessages([
                    'class_id' => ['Choisissez une classe de l’année scolaire active de cet établissement.'],
                ]);
            }

            if ((string) $currentEnrollment->classroom_id === (string) $classroom->id) {
                throw ValidationException::withMessages([
                    'class_id' => ['Choisissez une classe différente de la classe actuelle.'],
                ]);
            }

            $activeEnrollmentCount = $classroom->studentEnrollments()
                ->where('school_year_id', $schoolYear->id)
                ->where('is_current', true)
                ->whereHas('student', fn (Builder $query) => $query->where('status', 'actif'))
                ->count();

            if ($activeEnrollmentCount >= $classroom->capacity) {
                throw ValidationException::withMessages([
                    'class_id' => ["La classe {$classroom->full_name} a atteint sa capacité ({$classroom->capacity})."],
                ]);
            }

            $currentEnrollment->update(['is_current' => false]);
            StudentEnrollment::query()->create([
                'establishment_id' => $lockedEstablishment->id,
                'student_id' => $lockedStudent->id,
                'school_year_id' => $schoolYear->id,
                'classroom_id' => $classroom->id,
                'type' => 'changement_classe',
                'is_current' => true,
                'enrolled_at' => now()->toDateString(),
                'note' => trim($validated['note']),
            ]);

            $lockedStudent->load(['guardians', 'enrollments.classroom.academicStructureNode.parent.parent.parent.parent']);
            $this->attachCurrentEnrollment($lockedStudent, $schoolYear->id);

            return $lockedStudent;
        }, 3);

        return (new StudentResource($student))->response();
    }

    public function updateStatus(Request $request, Establishment $establishment, Student $student): JsonResponse
    {
        abort_unless((string) $student->establishment_id === (string) $establishment->id, Response::HTTP_NOT_FOUND);

        $validated = $request->validate([
            'status' => ['required', Rule::in(Student::STATUSES)],
            'reason' => ['required', 'string', 'min:3', 'max:2000'],
        ]);

        $student = DB::transaction(function () use ($request, $establishment, $student, $validated): Student {
            $lockedEstablishment = Establishment::query()
                ->whereKey($establishment->id)
                ->lockForUpdate()
                ->firstOrFail();
            $lockedStudent = $lockedEstablishment->students()
                ->whereKey($student->id)
                ->lockForUpdate()
                ->firstOrFail();
            $previousStatus = $lockedStudent->status;

            if ($previousStatus === $validated['status']) {
                throw ValidationException::withMessages([
                    'status' => ['Choisissez un statut différent du statut actuel.'],
                ]);
            }

            $lockedStudent->update(['status' => $validated['status']]);
            StudentStatusChange::query()->create([
                'establishment_id' => $lockedEstablishment->id,
                'student_id' => $lockedStudent->id,
                'changed_by_user_id' => $request->user()?->getAuthIdentifier(),
                'previous_status' => $previousStatus,
                'new_status' => $validated['status'],
                'reason' => trim($validated['reason']),
                'changed_at' => now(),
            ]);

            $lockedStudent->load(['guardians', 'enrollments.classroom.academicStructureNode.parent.parent.parent.parent']);
            $currentYearId = $lockedEstablishment->schoolYears()->where('is_current', true)->value('id');
            $this->attachCurrentEnrollment($lockedStudent, $currentYearId);

            return $lockedStudent;
        }, 3);

        return (new StudentResource($student))->response();
    }

    public function show(Request $request, Establishment $establishment, Student $student): JsonResponse
    {
        abort_unless((string) $student->establishment_id === (string) $establishment->id, Response::HTTP_NOT_FOUND);

        $student->load(['guardians', 'enrollments.classroom.academicStructureNode.parent.parent.parent.parent', 'enrollments.schoolYear']);
        $currentYearId = $establishment->schoolYears()->where('is_current', true)->value('id');
        $currentEnrollment = $this->attachCurrentEnrollment($student, $currentYearId);
        $studentPayload = StudentResource::make($student)->resolve($request);

        return response()->json([
            'data' => [
                'student' => $studentPayload,
                'class_name' => $currentEnrollment?->classroom?->full_name ?? '',
                'class_full_name' => $currentEnrollment?->classroom?->full_name ?? '',
                'guardians' => $student->guardians->map(fn (Guardian $guardian): array => [
                    'id' => (string) $guardian->id,
                    'user_id' => $guardian->user_id === null ? null : (string) $guardian->user_id,
                    'full_name' => $guardian->full_name,
                    'phone' => $guardian->phone,
                    'email' => $guardian->email,
                    'profession' => $guardian->profession,
                    'address' => $guardian->address,
                    'relation' => $guardian->pivot->relation,
                    'is_primary' => (bool) $guardian->pivot->is_primary,
                ])->values(),
                'enrollments' => $student->enrollments
                    ->sortByDesc('id')
                    ->map(fn (StudentEnrollment $enrollment): array => $this->enrollmentPayload($enrollment))
                    ->values(),
                'attendance' => $student->attendances()
                    ->with('recordedBy')
                    ->where('session_id', 'journee')
                    ->orderByDesc('date')
                    ->limit(30)
                    ->get()
                    ->map(fn (StudentAttendance $record): array => [
                        'id' => (string) $record->getKey(),
                        'school_id' => (string) $record->establishment_id,
                        'student_id' => (string) $record->student_id,
                        'class_id' => (string) $record->classroom_id,
                        'date' => (string) $record->date,
                        'session_id' => 'journee',
                        'status' => $record->status,
                        'justification' => $record->justification,
                        'reason' => $record->reason,
                        'attachment_name' => null,
                        'recorded_by' => $record->recordedBy?->name ?? '',
                        'recorded_at' => $record->recorded_at->toISOString(),
                    ])
                    ->values(),
                'charges' => [],
                'payments' => [],
                'balance' => null,
            ],
        ]);
    }

    public function guardians(Establishment $establishment): JsonResponse
    {
        $guardians = Guardian::query()
            ->whereHas('students', fn (Builder $query) => $query->where('students.establishment_id', $establishment->id))
            ->with(['user', 'students' => function ($query) use ($establishment): void {
                $query->where('students.establishment_id', $establishment->id)
                    ->with(['enrollments.classroom.academicStructureNode.parent.parent.parent.parent', 'enrollments.schoolYear']);
            }])
            ->orderBy('full_name')
            ->get();

        return response()->json([
            'data' => $guardians->map(fn (Guardian $guardian): array => [
                'id' => (string) $guardian->id,
                'user_id' => $guardian->user_id === null ? null : (string) $guardian->user_id,
                'full_name' => $guardian->full_name,
                'phone' => $guardian->phone,
                'email' => $guardian->email,
                'profession' => $guardian->profession,
                'address' => $guardian->address,
                'account_status' => $guardian->user === null
                    ? 'inactive'
                    : (! $guardian->user->is_active
                        ? 'disabled'
                        : ($guardian->user->requires_password_setup ? 'pending' : 'active')),
                'children' => $guardian->students->map(function (Student $student): array {
                    $enrollment = $student->enrollments->sortByDesc('id')->first();

                    return [
                        'id' => (string) $student->id,
                        'name' => trim($student->last_name.' '.$student->first_name),
                        'class_name' => $enrollment?->classroom?->full_name ?? '',
                        'class_full_name' => $enrollment?->classroom?->full_name ?? '',
                    ];
                })->values(),
            ])->values(),
        ]);
    }

    public function searchParents(Request $request, Establishment $establishment): JsonResponse
    {
        $validated = $request->validate([
            'q' => ['required', 'string', 'min:2', 'max:100'],
        ]);
        $term = trim($validated['q']);
        $phonePatterns = $this->phoneSearchPatterns($term);
        $userMatches = User::query()
            ->where('is_active', true)
            ->whereDoesntHave('platformRoles', fn (Builder $query): Builder => $this->activePlatformRoleQuery($query))
            ->where(function (Builder $query) use ($term, $phonePatterns): void {
                $like = '%'.mb_strtolower($term).'%';
                $query->whereRaw('LOWER(name) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(email) LIKE ?', [$like]);

                foreach ($phonePatterns as $pattern) {
                    $query->orWhere('phone', 'LIKE', '%'.$pattern.'%');
                }
            })
            ->orderBy('name')
            ->limit(20)
            ->get();

        $candidates = [];
        foreach ($userMatches as $user) {
            $guardian = Guardian::query()->where('user_id', $user->getKey())->first();
            $candidates['user:'.$user->getKey()] = $this->parentCandidate($user, $guardian, $establishment);
        }

        $guardianMatches = Guardian::query()
            ->with('user')
            ->where(function (Builder $query) use ($term, $phonePatterns): void {
                $like = '%'.mb_strtolower($term).'%';
                $query->whereRaw('LOWER(full_name) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(email) LIKE ?', [$like]);

                foreach ($phonePatterns as $pattern) {
                    $query->orWhere('phone', 'LIKE', '%'.$pattern.'%');
                }
            })
            ->orderBy('full_name')
            ->limit(20)
            ->get();

        foreach ($guardianMatches as $guardian) {
            $user = $guardian->user;
            if ($user !== null && (! $user->is_active || $this->isActivePlatformAdministrator($user))) {
                continue;
            }

            $key = $user === null ? 'guardian:'.$guardian->getKey() : 'user:'.$user->getKey();
            if (isset($candidates[$key])) {
                continue;
            }

            $candidates[$key] = $this->parentCandidate($user, $guardian, $establishment);
        }

        return response()->json([
            'data' => collect($candidates)
                ->sortBy(fn (array $candidate): string => mb_strtolower($candidate['nom_complet']))
                ->take(20)
                ->values(),
        ]);
    }

    public function activateGuardian(
        Establishment $establishment,
        Guardian $guardian,
        PhoneInvitationService $invitations,
    ): JsonResponse {
        abort_unless(
            $guardian->students()->where('students.establishment_id', $establishment->getKey())->exists(),
            Response::HTTP_NOT_FOUND,
        );

        $phone = $this->normalizeGuardianPhone($guardian->phone);
        $user = DB::transaction(function () use ($guardian, $phone): User {
            $lockedGuardian = Guardian::query()->lockForUpdate()->findOrFail($guardian->getKey());
            $user = $lockedGuardian->user_id === null
                ? User::query()->where('phone', $phone)->lockForUpdate()->first()
                : User::query()->lockForUpdate()->findOrFail($lockedGuardian->user_id);

            if ($user !== null) {
                if (! $user->is_active) {
                    throw ValidationException::withMessages([
                        'guardian' => ['Le compte BOTANGI associé à ce numéro est désactivé. Un administrateur doit d’abord le réactiver.'],
                    ]);
                }

                if ($lockedGuardian->user_id === null && ! $user->requires_password_setup && $user->phone_verified_at === null) {
                    throw ValidationException::withMessages([
                        'phone' => ['Ce numéro est déjà lié à un compte dont le téléphone n’a pas été confirmé. Le parent doit d’abord confirmer son numéro ou utiliser son compte existant.'],
                    ]);
                }

                $otherGuardianExists = Guardian::query()
                    ->where('user_id', $user->getKey())
                    ->where('id', '!=', $lockedGuardian->getKey())
                    ->exists();

                if ($otherGuardianExists) {
                    throw ValidationException::withMessages([
                        'guardian' => ['Ce compte est déjà lié à un autre dossier parent. Vérifiez les doublons de téléphone avant de continuer.'],
                    ]);
                }

                if ($user->phone !== $phone && $user->requires_password_setup) {
                    $user->forceFill(['phone' => $phone])->save();
                } elseif ($user->phone !== $phone && $lockedGuardian->user_id !== null) {
                    throw ValidationException::withMessages([
                        'phone' => ['Le numéro du compte parent ne correspond plus au dossier. Mettez d’abord à jour le numéro associé au compte.'],
                    ]);
                }
            } else {
                $user = User::query()->create([
                    'name' => trim($lockedGuardian->full_name),
                    'phone' => $phone,
                    'password' => Str::random(64),
                    'requires_password_setup' => true,
                ]);
            }

            if ($lockedGuardian->user_id === null) {
                $lockedGuardian->forceFill([
                    'user_id' => $user->getKey(),
                    'phone' => $phone,
                ])->save();
            }

            return $user;
        }, 3);

        if (! $user->requires_password_setup) {
            return response()->json([
                'data' => [
                    'account_status' => 'active',
                    'invitation_pending' => false,
                ],
                'invitation_sent' => false,
                'invitation_logged' => false,
                'invitation_channel' => 'none',
                'manual_code' => null,
                'message' => 'Ce parent possède déjà un compte actif. Il peut se connecter avec ses identifiants habituels.',
            ]);
        }

        $delivery = $invitations->send($user);
        $statusCode = $delivery['success']
            ? Response::HTTP_OK
            : ($delivery['throttled'] ? Response::HTTP_TOO_MANY_REQUESTS : Response::HTTP_UNPROCESSABLE_ENTITY);

        return response()->json([
            'data' => [
                'account_status' => 'pending',
                'invitation_pending' => true,
            ],
            'invitation_sent' => $delivery['invitation_sent'],
            'invitation_logged' => $delivery['invitation_logged'],
            'invitation_channel' => $delivery['invitation_channel'],
            'manual_code' => $delivery['manual_code'] ?? null,
            'message' => $delivery['message'],
        ], $statusCode);
    }

    private function normalizeGuardianPhone(string $phone): string
    {
        $digits = preg_replace('/\D+/', '', trim($phone)) ?? '';

        if (preg_match('/^0[0-9]{9}$/', $digits) === 1) {
            return PhoneInvitationService::normalizePhone('+243'.substr($digits, 1));
        }

        if (preg_match('/^243[0-9]{9}$/', $digits) === 1) {
            return PhoneInvitationService::normalizePhone('+'.$digits);
        }

        return PhoneInvitationService::normalizePhone($phone);
    }

    public function enrollments(Establishment $establishment): JsonResponse
    {
        $enrollments = $establishment->studentEnrollments()
            ->with(['student', 'classroom.academicStructureNode.parent.parent.parent.parent'])
            ->latest('enrolled_at')
            ->latest('id')
            ->get();

        return response()->json([
            'data' => $enrollments->map(fn (StudentEnrollment $enrollment): array => $this->enrollmentPayload($enrollment))
                ->values(),
        ]);
    }

    private function resolveGuardian(array $guardianInput, Establishment $establishment): Guardian
    {
        $existingParentId = $guardianInput['existing_parent_id'] ?? null;
        if (is_string($existingParentId)) {
            if (preg_match('/^user:([1-9][0-9]*)$/', $existingParentId, $matches) === 1) {
                $guardianInput['existing_user_id'] = (int) $matches[1];
            } elseif (preg_match('/^guardian:([1-9][0-9]*)$/', $existingParentId, $matches) === 1) {
                $guardianInput['existing_guardian_id'] = (int) $matches[1];
            } else {
                throw ValidationException::withMessages([
                    'guardian.existing_parent_id' => ['Choisissez un compte parent valide dans les résultats de recherche.'],
                ]);
            }
        }

        if (! empty($guardianInput['existing_user_id'])) {
            $user = User::query()->lockForUpdate()->findOrFail($guardianInput['existing_user_id']);
            if (! $user->is_active || $this->isActivePlatformAdministrator($user)) {
                throw ValidationException::withMessages([
                    'guardian.existing_user_id' => ['Ce compte ne peut pas être rattaché à un élève de cet établissement.'],
                ]);
            }

            $guardian = Guardian::query()->where('user_id', $user->getKey())->lockForUpdate()->first();
            if ($guardian === null) {
                $guardian = Guardian::query()->create([
                    'user_id' => $user->getKey(),
                    'full_name' => trim($user->name),
                    'phone' => $user->phone ?? '',
                    'email' => $user->email,
                    'address' => null,
                ]);
            }

            return $guardian->load('user');
        }

        $existingGuardianId = $guardianInput['existing_guardian_id'] ?? null;
        if ($existingGuardianId !== null) {
            $guardian = Guardian::query()->with('user')->lockForUpdate()->findOrFail($existingGuardianId);
            if ($guardian->user !== null && (! $guardian->user->is_active || $this->isActivePlatformAdministrator($guardian->user))) {
                throw ValidationException::withMessages([
                    'guardian.existing_guardian_id' => ['Ce compte ne peut pas être rattaché à un élève de cet établissement.'],
                ]);
            }

            return $guardian;
        }

        if (! empty($guardianInput['existing_id'])) {
            $guardian = Guardian::query()
                ->whereKey($guardianInput['existing_id'])
                ->whereHas('students', fn (Builder $query) => $query->where('students.establishment_id', $establishment->id))
                ->first();

            if ($guardian === null) {
                throw ValidationException::withMessages([
                    'guardian.existing_id' => ['Choisissez un parent déjà associé à un élève de cet établissement.'],
                ]);
            }

            return $guardian;
        }

        $phone = $this->normalizeGuardianPhone((string) ($guardianInput['phone'] ?? ''));
        $email = filled($guardianInput['email'] ?? null)
            ? Str::lower(trim($guardianInput['email']))
            : null;
        $phonePatterns = $this->phoneSearchPatterns($phone);
        $duplicateUser = User::query()
            ->where(function (Builder $query) use ($email, $phonePatterns): void {
                if ($email !== null) {
                    $query->whereRaw('LOWER(email) = ?', [$email]);
                }
                foreach ($phonePatterns as $pattern) {
                    $method = $email === null && $pattern === $phonePatterns[0] ? 'where' : 'orWhere';
                    $query->{$method}('phone', 'LIKE', '%'.$pattern.'%');
                }
            })
            ->exists();

        $duplicateGuardian = Guardian::query()
            ->where(function (Builder $query) use ($email, $phonePatterns): void {
                if ($email !== null) {
                    $query->whereRaw('LOWER(email) = ?', [$email]);
                }
                foreach ($phonePatterns as $pattern) {
                    $method = $email === null && $pattern === $phonePatterns[0] ? 'where' : 'orWhere';
                    $query->{$method}('phone', 'LIKE', '%'.$pattern.'%');
                }
            })
            ->exists();

        if ($duplicateUser || $duplicateGuardian) {
            throw ValidationException::withMessages([
                'guardian' => ['Un parent ou compte BOTANGI correspond à cet e-mail ou à ce téléphone. Recherchez-le dans « Parent existant » pour le rattacher sans créer de doublon.'],
            ]);
        }

        return Guardian::query()->create([
            'full_name' => trim($guardianInput['full_name']),
            'phone' => $phone,
            'email' => $email,
            'address' => null,
        ]);
    }

    /** @return array<string, mixed> */
    private function parentCandidate(?User $user, ?Guardian $guardian, Establishment $establishment): array
    {
        $staffMember = $user !== null
            ? $this->currentSchoolStaffMember($user, $establishment)
            : $this->currentSchoolStaffMemberByContact($guardian?->email, $guardian?->phone, $establishment);
        $name = $user?->name ?? $guardian?->full_name ?? '';
        $phone = $user?->phone ?? $guardian?->phone;
        $email = $user?->email ?? $guardian?->email;

        return [
            'id' => $user !== null ? 'user:'.$user->getKey() : 'guardian:'.$guardian?->getKey(),
            'nom_complet' => $name,
            'telephone_masque_ou_complet' => $this->maskPhone($phone),
            'email' => $email,
            'est_personnel_ecole_courante' => $staffMember !== null,
            'compte_botangi_existant' => $user !== null,
        ];
    }

    private function currentSchoolStaffMember(User $user, Establishment $establishment): ?StaffMember
    {
        $now = now();
        $staffMemberIds = $user->establishmentRoles()
            ->where('roles.scope', Role::SCOPE_ESTABLISHMENT)
            ->wherePivot('establishment_id', $establishment->getKey())
            ->wherePivotNull('revoked_at')
            ->wherePivot('valid_from', '<=', $now)
            ->where(fn (Builder $query): Builder => $query->whereNull('user_establishment_roles.valid_until')
                ->orWhere('user_establishment_roles.valid_until', '>', $now))
            ->whereNotNull('user_establishment_roles.staff_member_id')
            ->pluck('user_establishment_roles.staff_member_id');

        $query = $establishment->staffMembers()
            ->where('status', '!=', 'parti')
            ->whereHas('staffFunction', fn (Builder $query): Builder => $query->where('is_active', true))
            ->with('staffFunction');

        if ($staffMemberIds->isNotEmpty()) {
            return $query->whereIn('id', $staffMemberIds)->first();
        }

        return $query->get()->first(fn (StaffMember $staffMember): bool => $this->staffContactMatches(
            $user->email,
            $user->phone,
            $staffMember,
        ));
    }

    private function currentSchoolStaffMemberByContact(?string $email, ?string $phone, Establishment $establishment): ?StaffMember
    {
        return $establishment->staffMembers()
            ->where('status', '!=', 'parti')
            ->whereHas('staffFunction', fn (Builder $query): Builder => $query->where('is_active', true))
            ->with('staffFunction')
            ->get()
            ->first(fn (StaffMember $staffMember): bool => $this->staffContactMatches($email, $phone, $staffMember));
    }

    private function staffContactMatches(?string $email, ?string $phone, StaffMember $staffMember): bool
    {
        $normalizedEmail = filled($email) ? Str::lower(trim($email)) : null;
        if ($normalizedEmail !== null && filled($staffMember->email)
            && Str::lower(trim($staffMember->email)) === $normalizedEmail) {
            return true;
        }

        $normalizedPhone = $this->normalizePhoneDigits($phone);

        return $normalizedPhone !== null
            && $normalizedPhone === $this->normalizePhoneDigits($staffMember->phone);
    }

    /** @return list<string> */
    private function phoneSearchPatterns(string $value): array
    {
        $digits = preg_replace('/\\D+/', '', $value) ?? '';
        if ($digits === '') {
            return [];
        }

        $patterns = [$digits];
        $patterns[] = implode('%', str_split($digits, 3));
        $normalized = $this->normalizePhoneDigits($value);
        if ($normalized !== null) {
            $patterns[] = $normalized;
            $patterns[] = implode('%', str_split($normalized, 3));
            if (str_starts_with($normalized, '243') && strlen($normalized) === 12) {
                $patterns[] = '0'.substr($normalized, 3);
                $patterns[] = substr($normalized, 3);
            }
        }

        return array_values(array_unique(array_filter($patterns, fn (string $pattern): bool => strlen($pattern) >= 2)));
    }

    private function normalizePhoneDigits(?string $phone): ?string
    {
        if (! filled($phone)) {
            return null;
        }

        $digits = preg_replace('/\\D+/', '', (string) $phone) ?? '';
        if (preg_match('/^0[0-9]{9}$/', $digits) === 1) {
            return '243'.substr($digits, 1);
        }
        if (preg_match('/^243[0-9]{9}$/', $digits) === 1) {
            return $digits;
        }

        return $digits === '' ? null : $digits;
    }

    private function maskPhone(?string $phone): ?string
    {
        if (! filled($phone)) {
            return null;
        }

        $phone = trim((string) $phone);
        $digits = preg_replace('/\\D+/', '', $phone) ?? '';
        if (strlen($digits) <= 4) {
            return str_repeat('•', max(1, strlen($digits)));
        }

        return mb_substr($phone, 0, min(4, mb_strlen($phone))).'••••'.substr($digits, -4);
    }

    private function isActivePlatformAdministrator(User $user): bool
    {
        $now = now();

        return $user->platformRoles()
            ->where('roles.scope', Role::SCOPE_PLATFORM)
            ->wherePivotNull('revoked_at')
            ->wherePivot('valid_from', '<=', $now)
            ->where(fn (Builder $query): Builder => $query->whereNull('user_platform_roles.valid_until')
                ->orWhere('user_platform_roles.valid_until', '>', $now))
            ->exists();
    }

    private function activePlatformRoleQuery(Builder $query): Builder
    {
        $now = now();

        return $query
            ->where('roles.scope', Role::SCOPE_PLATFORM)
            ->whereNull('user_platform_roles.revoked_at')
            ->where('user_platform_roles.valid_from', '<=', $now)
            ->where(fn (Builder $query): Builder => $query->whereNull('user_platform_roles.valid_until')
                ->orWhere('user_platform_roles.valid_until', '>', $now));
    }

    private function allocateMatricule(Establishment $establishment, int $entryYear, string $prefix): string
    {
        $counter = $establishment->studentMatriculeCounters()
            ->where('entry_year', $entryYear)
            ->lockForUpdate()
            ->first();

        if (! $counter instanceof StudentMatriculeCounter) {
            $counter = $establishment->studentMatriculeCounters()->create([
                'entry_year' => $entryYear,
                'last_number' => 0,
            ]);
        }

        $nextNumber = $counter->last_number + 1;

        if ($nextNumber > 9999) {
            throw ValidationException::withMessages([
                'matricule' => ['La limite annuelle de 9 999 nouveaux matricules est atteinte pour cet établissement.'],
            ]);
        }

        $counter->update(['last_number' => $nextNumber]);

        return sprintf('%s-%02d-%04d', $prefix, $entryYear % 100, $nextNumber);
    }

    private function entryYear(SchoolYear $schoolYear): int
    {
        if ($schoolYear->start_date !== null) {
            return (int) $schoolYear->start_date->format('Y');
        }

        if (preg_match('/^(\d{4})/', $schoolYear->label, $matches) === 1) {
            return (int) $matches[1];
        }

        throw ValidationException::withMessages([
            'school_year' => ['Indiquez une date de début ou un libellé d’année commençant par quatre chiffres.'],
        ]);
    }

    private function resolveMatriculePrefix(Establishment $establishment): string
    {
        $prefix = strtoupper(trim((string) $establishment->matricule_prefix));

        if (! preg_match('/^[A-Z]{3,4}$/', $prefix)) {
            $normalizedName = Str::of($establishment->name)
                ->ascii()
                ->upper()
                ->replaceMatches('/[^A-Z0-9]+/', ' ')
                ->squish()
                ->toString();
            $words = array_values(array_filter(explode(' ', $normalizedName)));
            $prefix = implode('', array_map(fn (string $word): string => substr($word, 0, 1), array_slice($words, 0, 4)));

            if (strlen($prefix) < 3) {
                $letters = str_replace(' ', '', $normalizedName);
                $prefix = substr(str_pad($letters, 3, 'X'), 0, 4);
            }

            $establishment->update(['matricule_prefix' => $prefix]);
        }

        return $prefix;
    }

    private function attachCurrentEnrollment(Student $student, mixed $currentYearId): ?StudentEnrollment
    {
        $enrollment = $student->enrollments
            ->first(fn (StudentEnrollment $item): bool => (string) $item->school_year_id === (string) $currentYearId && $item->is_current)
            ?? $student->enrollments->first(fn (StudentEnrollment $item): bool => $item->is_current)
            ?? $student->enrollments->sortByDesc('id')->first();

        $student->setRelation('currentEnrollment', $enrollment);

        return $enrollment;
    }

    /** @return array{id: string, student_id: string, school_id: string, class_id: string, year_id: string, type: string, date: string, note: string|null, student_name: string, class_name: string, class_full_name: string} */
    private function enrollmentPayload(StudentEnrollment $enrollment): array
    {
        return [
            'id' => (string) $enrollment->id,
            'student_id' => (string) $enrollment->student_id,
            'school_id' => (string) $enrollment->establishment_id,
            'class_id' => (string) $enrollment->classroom_id,
            'year_id' => (string) $enrollment->school_year_id,
            'type' => $enrollment->type,
            'is_current' => (bool) $enrollment->is_current,
            'date' => $enrollment->enrolled_at->toDateString(),
            'note' => $enrollment->note,
            'student_name' => $enrollment->relationLoaded('student') && $enrollment->student !== null
                ? trim($enrollment->student->last_name.' '.$enrollment->student->post_name.' '.$enrollment->student->first_name)
                : '',
            'class_name' => $enrollment->relationLoaded('classroom') && $enrollment->classroom !== null
                ? $enrollment->classroom->full_name
                : '',
            'class_full_name' => $enrollment->relationLoaded('classroom') && $enrollment->classroom !== null
                ? $enrollment->classroom->full_name
                : '',
        ];
    }
}
