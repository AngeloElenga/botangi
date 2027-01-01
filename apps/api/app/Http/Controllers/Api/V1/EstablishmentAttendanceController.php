<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AttendanceAuditLog;
use App\Models\Classroom;
use App\Models\Establishment;
use App\Models\SchoolYear;
use App\Models\StaffMember;
use App\Models\StaffPresence;
use App\Models\Student;
use App\Models\StudentAttendance;
use App\Models\StudentEnrollment;
use App\Models\TeacherAssignment;
use App\Models\TeacherCourseAttendance;
use App\Models\User;
use App\Services\TeacherAssignmentScope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

class EstablishmentAttendanceController extends Controller
{
    public function roll(Request $request, Establishment $establishment, Classroom $classroom): JsonResponse
    {
        $validated = $request->validate(['date' => ['required', 'date_format:Y-m-d']]);
        $this->ensureCurrentClassroom($establishment, $classroom);
        $this->assertTeacherClassScope($request, $establishment, $classroom);

        $enrollments = StudentEnrollment::query()
            ->where('establishment_id', $establishment->getKey())
            ->where('school_year_id', $classroom->school_year_id)
            ->where('classroom_id', $classroom->getKey())
            ->where('is_current', true)
            ->whereHas('student', fn (Builder $query) => $query->where('status', 'actif'))
            ->with('student')
            ->get()
            ->sortBy(fn (StudentEnrollment $enrollment): string => mb_strtolower($enrollment->student->last_name.' '.$enrollment->student->first_name))
            ->values();

        $records = StudentAttendance::query()
            ->where('establishment_id', $establishment->getKey())
            ->where('classroom_id', $classroom->getKey())
            ->where('date', $validated['date'])
            ->where('session_id', 'journee')
            ->get()
            ->keyBy('student_id');

        return response()->json([
            'data' => $enrollments->map(function (StudentEnrollment $enrollment) use ($records): array {
                /** @var Student $student */
                $student = $enrollment->student;
                $record = $records->get($student->getKey());

                return [
                    'student_id' => (string) $student->getKey(),
                    'name' => trim($student->last_name.' '.($student->post_name ?? '').' '.$student->first_name),
                    'matricule' => $student->matricule,
                    'status' => $record?->status,
                    'reason' => $record?->reason,
                ];
            }),
        ]);
    }

    public function saveRoll(Request $request, Establishment $establishment, Classroom $classroom): Response
    {
        $validated = $request->validate([
            'date' => ['required', 'date_format:Y-m-d', 'before_or_equal:today'],
            'entries' => ['required', 'array', 'min:1'],
            'entries.*.student_id' => ['required', 'integer', 'distinct'],
            'entries.*.status' => ['required', Rule::in(StudentAttendance::STATUSES)],
            'entries.*.reason' => ['nullable', 'string', 'max:1000'],
        ]);
        $this->ensureCurrentClassroom($establishment, $classroom);
        $this->assertTeacherClassScope($request, $establishment, $classroom);

        $studentIds = collect($validated['entries'])->pluck('student_id')->map(fn ($id): int => (int) $id);
        $enrolledStudentIds = StudentEnrollment::query()
            ->where('establishment_id', $establishment->getKey())
            ->where('school_year_id', $classroom->school_year_id)
            ->where('classroom_id', $classroom->getKey())
            ->where('is_current', true)
            ->whereIn('student_id', $studentIds)
            ->whereHas('student', fn (Builder $query) => $query->where('status', 'actif'))
            ->pluck('student_id')
            ->map(fn ($id): int => (int) $id);

        if ($enrolledStudentIds->count() !== $studentIds->count()) {
            throw ValidationException::withMessages([
                'entries' => ['Un ou plusieurs élèves ne sont pas actuellement inscrits dans cette classe.'],
            ]);
        }

        DB::transaction(function () use ($classroom, $establishment, $request, $validated): void {
            Classroom::query()->whereKey($classroom->getKey())->lockForUpdate()->firstOrFail();

            foreach ($validated['entries'] as $entry) {
                $record = StudentAttendance::query()
                    ->where('establishment_id', $establishment->getKey())
                    ->where('student_id', $entry['student_id'])
                    ->where('date', $validated['date'])
                    ->where('session_id', 'journee')
                    ->lockForUpdate()
                    ->first();
                $before = $record === null ? null : [
                    'status' => $record->status,
                    'justification' => $record->justification,
                ];
                $reason = array_key_exists('reason', $entry) ? trim((string) $entry['reason']) : $record?->reason;
                $justification = $record?->justification ?? 'aucune';

                if ($entry['status'] === 'absent' && filled($reason)) {
                    $justification = 'en_attente';
                } elseif (in_array($entry['status'], ['present', 'retard', 'depart_anticipe'], true)) {
                    $justification = 'aucune';
                    $reason = null;
                }

                $attributes = [
                    'establishment_id' => $establishment->getKey(),
                    'school_year_id' => $classroom->school_year_id,
                    'classroom_id' => $classroom->getKey(),
                    'student_id' => $entry['student_id'],
                    'session_id' => 'journee',
                    'date' => $validated['date'],
                    'status' => $entry['status'],
                    'justification' => $justification,
                    'reason' => $reason === '' ? null : $reason,
                    'recorded_by_user_id' => $request->user()?->getAuthIdentifier(),
                    'recorded_at' => now(),
                ];
                $after = [
                    'status' => $attributes['status'],
                    'justification' => $attributes['justification'],
                ];

                if ($record === null) {
                    $record = StudentAttendance::query()->create($attributes);
                    $this->audit($establishment, $request->user(), 'eleve', $record->getKey(), 'created', null, $after);

                    continue;
                }

                if ($before !== $after || $record->reason !== $attributes['reason'] || (string) $record->classroom_id !== (string) $attributes['classroom_id']) {
                    $record->update($attributes);
                    $this->audit($establishment, $request->user(), 'eleve', $record->getKey(), 'updated', $before, $after);
                }
            }
        });

        return response()->noContent();
    }

    public function summary(Request $request, Establishment $establishment): JsonResponse
    {
        $validated = $request->validate(['date' => ['required', 'date_format:Y-m-d']]);
        $schoolYear = $this->currentSchoolYear($establishment);

        if ($schoolYear === null) {
            return response()->json(['data' => []]);
        }

        $classes = $schoolYear->classrooms()
            ->with('academicStructureNode.parent.parent.parent.parent')
            ->withCount(['studentEnrollments as total' => function (Builder $query): void {
                $query->where('is_current', true)
                    ->whereHas('student', fn (Builder $studentQuery) => $studentQuery->where('status', 'actif'));
            }])
            ->get()
            ->sortBy(fn (Classroom $classroom): string => $classroom->pedagogical_sort_key)
            ->values();
        $allowedClassroomIds = app(TeacherAssignmentScope::class)->classroomIds($request->user(), $establishment, (int) $schoolYear->getKey());
        if ($allowedClassroomIds !== null) {
            $classes = $classes->whereIn('id', $allowedClassroomIds)->values();
        }
        $records = StudentAttendance::query()
            ->where('establishment_id', $establishment->getKey())
            ->where('school_year_id', $schoolYear->getKey())
            ->where('date', $validated['date'])
            ->where('session_id', 'journee')
            ->get()
            ->groupBy('classroom_id');

        return response()->json([
            'data' => $classes->map(function (Classroom $classroom) use ($records): array {
                $entries = $records->get($classroom->getKey(), collect());

                return [
                    'class_id' => (string) $classroom->getKey(),
                    'class_name' => $classroom->full_name,
                    'class_full_name' => $classroom->full_name,
                    'group_label' => $classroom->group_label,
                    'total' => (int) $classroom->total,
                    'present' => $entries->where('status', 'present')->count(),
                    'absent' => $entries->where('status', 'absent')->count(),
                    'late' => $entries->where('status', 'retard')->count(),
                    'done' => $entries->isNotEmpty(),
                ];
            }),
        ]);
    }

    public function trend(Request $request, Establishment $establishment): JsonResponse
    {
        $schoolYear = $this->currentSchoolYear($establishment);
        $today = Carbon::today();
        $from = $today->copy()->subDays(29);

        $allowedClassroomIds = $schoolYear === null ? null : app(TeacherAssignmentScope::class)->classroomIds($request->user(), $establishment, (int) $schoolYear->getKey());
        $studentRecords = $schoolYear === null ? collect() : StudentAttendance::query()
            ->where('establishment_id', $establishment->getKey())
            ->where('school_year_id', $schoolYear->getKey())
            ->where('session_id', 'journee')
            ->when($allowedClassroomIds !== null, fn (Builder $query): Builder => $query->whereIn('classroom_id', $allowedClassroomIds))
            ->whereBetween('date', [$from->toDateString(), $today->toDateString()])
            ->get()
            ->groupBy(fn (StudentAttendance $record): string => (string) $record->date);
        $staffRecords = ($allowedClassroomIds === null ? StaffPresence::query() : StaffPresence::query()->whereRaw('1 = 0'))
            ->where('establishment_id', $establishment->getKey())
            ->whereBetween('date', [$from->toDateString(), $today->toDateString()])
            ->get()
            ->groupBy(fn (StaffPresence $record): string => (string) $record->date);
        $trend = [];

        for ($date = $from->copy(); $date->lessThanOrEqualTo($today); $date->addDay()) {
            $key = $date->toDateString();
            $students = $studentRecords->get($key, collect());
            $staff = $staffRecords->get($key, collect());
            $studentPresent = $students->whereIn('status', ['present', 'retard'])->count();
            $staffPresent = $staff->whereIn('status', ['present', 'retard'])->count();

            $trend[] = [
                'date' => $key,
                'eleves' => $students->isEmpty() ? null : round(($studentPresent / $students->count()) * 100, 1),
                'personnel' => $staff->isEmpty() ? null : round(($staffPresent / $staff->count()) * 100, 1),
            ];
        }

        return response()->json(['data' => $trend]);
    }

    public function alerts(Request $request, Establishment $establishment): JsonResponse
    {
        $validated = $request->validate(['threshold' => ['sometimes', 'integer', 'min:1', 'max:20']]);
        $threshold = (int) ($validated['threshold'] ?? 3);
        $schoolYear = $this->currentSchoolYear($establishment);

        if ($schoolYear === null) {
            return response()->json(['data' => []]);
        }

        $records = StudentAttendance::query()
            ->with(['student', 'classroom.academicStructureNode.parent.parent.parent.parent'])
            ->where('establishment_id', $establishment->getKey())
            ->where('school_year_id', $schoolYear->getKey())
            ->when(
                ($allowedClassroomIds = app(TeacherAssignmentScope::class)->classroomIds($request->user(), $establishment, (int) $schoolYear->getKey())) !== null,
                fn (Builder $query): Builder => $query->whereIn('classroom_id', $allowedClassroomIds),
            )
            ->where('session_id', 'journee')
            ->whereHas('student', fn (Builder $query) => $query->where('status', 'actif'))
            ->where(function (Builder $query): void {
                $query->where('status', 'retard')
                    ->orWhere(function (Builder $absenceQuery): void {
                        $absenceQuery->where('status', 'absent')->where('justification', '!=', 'acceptee');
                    });
            })
            ->orderByDesc('date')
            ->get()
            ->groupBy('student_id');

        $alerts = $records->map(function ($studentRecords): array {
            /** @var StudentAttendance $latest */
            $latest = $studentRecords->first();
            /** @var Student $student */
            $student = $latest->student;

            return [
                'student_id' => (string) $student->getKey(),
                'name' => trim($student->last_name.' '.($student->post_name ?? '').' '.$student->first_name),
                'class_name' => $latest->classroom?->full_name ?? '',
                'class_full_name' => $latest->classroom?->full_name ?? '',
                'group_label' => $latest->classroom?->group_label ?? 'Autres classes',
                'absences' => $studentRecords->where('status', 'absent')->count(),
                'lates' => $studentRecords->where('status', 'retard')->count(),
            ];
        })->filter(fn (array $row): bool => $row['absences'] >= $threshold || $row['lates'] >= $threshold + 1)
            ->sortByDesc('absences')
            ->values();

        return response()->json(['data' => $alerts]);
    }

    public function sessions(Request $request, Establishment $establishment): JsonResponse
    {
        $validated = $request->validate(['date' => ['required', 'date_format:Y-m-d']]);
        $schoolYear = $this->currentSchoolYear($establishment);

        if ($schoolYear === null) {
            return response()->json(['data' => []]);
        }

        $date = Carbon::createFromFormat('!Y-m-d', $validated['date']);
        $assignments = TeacherAssignment::query()
            ->where('establishment_id', $establishment->getKey())
            ->where('school_year_id', $schoolYear->getKey())
            ->where('day_of_week', $date->dayOfWeekIso)
            ->where('is_active', true)
            ->with(['classroom.academicStructureNode.parent.parent.parent.parent', 'academicCourse', 'staffMember'])
            ->orderBy('start_time')
            ->get();
        $attendance = TeacherCourseAttendance::query()
            ->where('establishment_id', $establishment->getKey())
            ->whereDate('date', $date->toDateString())
            ->whereIn('teacher_assignment_id', $assignments->modelKeys())
            ->get()
            ->keyBy('teacher_assignment_id');

        return response()->json([
            'data' => $assignments->map(function (TeacherAssignment $assignment) use ($attendance, $date): array {
                $classroom = $assignment->classroom;
                $teacher = $assignment->staffMember;

                return [
                    'id' => (string) $assignment->getKey(),
                    'school_id' => (string) $assignment->establishment_id,
                    'staff_id' => (string) $assignment->staff_member_id,
                    'class_id' => (string) $assignment->classroom_id,
                    'subject_id' => (string) $assignment->academic_course_id,
                    'date' => $date->toDateString(),
                    'start' => substr((string) $assignment->start_time, 0, 5),
                    'end' => substr((string) $assignment->end_time, 0, 5),
                    'teacher_status' => $attendance->get($assignment->getKey())?->status ?? 'non_renseignee',
                    'teacher_name' => $teacher === null ? '' : trim($teacher->first_name.' '.$teacher->last_name),
                    'class_name' => $classroom?->name ?? '',
                    'class_full_name' => $classroom?->full_name ?? $classroom?->name ?? '',
                    'subject_name' => $assignment->academicCourse?->label ?? '',
                ];
            }),
        ]);
    }

    public function setCourseSessionStatus(Request $request, Establishment $establishment, TeacherAssignment $assignment): Response
    {
        $validated = $request->validate([
            'date' => ['required', 'date_format:Y-m-d', 'before_or_equal:today'],
            'teacher_status' => ['required', Rule::in(TeacherCourseAttendance::STATUSES)],
        ]);
        abort_unless((int) $assignment->establishment_id === (int) $establishment->getKey(), Response::HTTP_NOT_FOUND);

        $schoolYear = $this->currentSchoolYear($establishment);
        $date = Carbon::createFromFormat('!Y-m-d', $validated['date']);
        abort_unless(
            $schoolYear !== null
                && (int) $assignment->school_year_id === (int) $schoolYear->getKey()
                && $assignment->is_active
                && (int) $assignment->day_of_week === $date->dayOfWeekIso,
            Response::HTTP_NOT_FOUND,
        );

        DB::transaction(function () use ($assignment, $establishment, $request, $validated): void {
            $lockedAssignment = TeacherAssignment::query()->whereKey($assignment->getKey())->lockForUpdate()->firstOrFail();
            $record = TeacherCourseAttendance::query()
                ->where('teacher_assignment_id', $lockedAssignment->getKey())
                ->whereDate('date', $validated['date'])
                ->lockForUpdate()
                ->first();
            $before = $record === null ? null : ['status' => $record->status];
            $after = ['status' => $validated['teacher_status']];

            if ($record === null) {
                $record = TeacherCourseAttendance::query()->create([
                    'establishment_id' => $establishment->getKey(),
                    'teacher_assignment_id' => $lockedAssignment->getKey(),
                    'date' => $validated['date'],
                    'status' => $validated['teacher_status'],
                    'recorded_by_user_id' => $request->user()?->getAuthIdentifier(),
                ]);
                $this->audit($establishment, $request->user(), 'cours_enseignant', $record->getKey(), 'created', null, $after);

                return;
            }

            if ($record->status !== $validated['teacher_status']) {
                $record->update([
                    'status' => $validated['teacher_status'],
                    'recorded_by_user_id' => $request->user()?->getAuthIdentifier(),
                ]);
                $this->audit($establishment, $request->user(), 'cours_enseignant', $record->getKey(), 'updated', $before, $after);
            }
        });

        return response()->noContent();
    }

    public function staffPresence(Request $request, Establishment $establishment): JsonResponse
    {
        $validated = $request->validate(['date' => ['required', 'date_format:Y-m-d']]);
        $staffMembers = $establishment->staffMembers()
            ->with('staffFunction')
            ->where('status', '!=', 'parti')
            ->orderBy('last_name')
            ->orderBy('first_name')
            ->get();
        $records = $establishment->staffPresences()
            ->where('date', $validated['date'])
            ->get()
            ->keyBy('staff_member_id');

        return response()->json([
            'data' => $staffMembers->map(function (StaffMember $staff) use ($records, $validated): array {
                $record = $records->get($staff->getKey());

                return $this->staffPresencePayload(
                    $record,
                    $staff,
                    $validated['date'],
                    $record?->status ?? ($staff->status === 'conge' ? 'conge' : 'non_renseignee'),
                );
            }),
        ]);
    }

    public function checkIn(Request $request, Establishment $establishment, StaffMember $staffMember): JsonResponse
    {
        $validated = $request->validate([
            'date' => ['required', 'date_format:Y-m-d', 'before_or_equal:today'],
            'time' => ['required', 'date_format:H:i'],
        ]);
        $this->ensureStaffMember($establishment, $staffMember);

        $record = DB::transaction(function () use ($establishment, $request, $staffMember, $validated): StaffPresence {
            $lockedStaff = $establishment->staffMembers()->whereKey($staffMember->getKey())->lockForUpdate()->firstOrFail();
            $record = StaffPresence::query()
                ->where('establishment_id', $establishment->getKey())
                ->where('staff_member_id', $lockedStaff->getKey())
                ->where('date', $validated['date'])
                ->lockForUpdate()
                ->first();

            if ($record?->arrival !== null) {
                throw ValidationException::withMessages(['arrival' => ['L’arrivée est déjà enregistrée pour cette journée.']]);
            }

            $before = $record === null ? null : $this->staffAuditValues($record);
            $late = substr((string) $lockedStaff->scheduled_start, 0, 5) < $validated['time'];
            $attributes = [
                'establishment_id' => $establishment->getKey(),
                'staff_member_id' => $lockedStaff->getKey(),
                'date' => $validated['date'],
                'arrival' => $validated['time'],
                'status' => $late ? 'retard' : 'present',
                'justification' => 'aucune',
                'reason' => null,
                'method' => 'manuel',
                'recorded_by_user_id' => $request->user()?->getAuthIdentifier(),
                'recorded_at' => now(),
            ];
            $record ??= new StaffPresence;
            $record->fill($attributes)->save();
            $this->audit(
                $establishment,
                $request->user(),
                'personnel',
                $record->getKey(),
                $before === null ? 'created' : 'checkin',
                $before,
                $this->staffAuditValues($record),
            );

            return $record->load('staffMember.staffFunction');
        });

        return response()->json(['data' => $this->staffPresencePayload($record, $record->staffMember, $validated['date'], $record->status)]);
    }

    public function checkOut(Request $request, Establishment $establishment, StaffMember $staffMember): JsonResponse
    {
        $validated = $request->validate([
            'date' => ['required', 'date_format:Y-m-d', 'before_or_equal:today'],
            'time' => ['required', 'date_format:H:i'],
        ]);
        $this->ensureStaffMember($establishment, $staffMember);

        $record = DB::transaction(function () use ($establishment, $request, $staffMember, $validated): StaffPresence {
            $record = StaffPresence::query()
                ->where('establishment_id', $establishment->getKey())
                ->where('staff_member_id', $staffMember->getKey())
                ->where('date', $validated['date'])
                ->lockForUpdate()
                ->first();

            if ($record === null || $record->arrival === null) {
                throw ValidationException::withMessages(['arrival' => ['Enregistrez l’arrivée avant le départ.']]);
            }

            if ($validated['time'] < substr((string) $record->arrival, 0, 5)) {
                throw ValidationException::withMessages(['time' => ['Le départ doit être postérieur à l’arrivée.']]);
            }

            if ($record->departure !== null) {
                throw ValidationException::withMessages(['departure' => ['Le départ est déjà enregistré pour cette journée.']]);
            }

            $before = $this->staffAuditValues($record);
            $record->update([
                'departure' => $validated['time'],
                'recorded_by_user_id' => $request->user()?->getAuthIdentifier(),
                'recorded_at' => now(),
            ]);
            $this->audit($establishment, $request->user(), 'personnel', $record->getKey(), 'checkout', $before, $this->staffAuditValues($record));

            return $record->load('staffMember.staffFunction');
        });

        return response()->json(['data' => $this->staffPresencePayload($record, $record->staffMember, $validated['date'], $record->status)]);
    }

    public function setStaffStatus(Request $request, Establishment $establishment, StaffMember $staffMember): JsonResponse
    {
        $validated = $request->validate([
            'date' => ['required', 'date_format:Y-m-d', 'before_or_equal:today'],
            'status' => ['required', Rule::in(StaffPresence::STATUSES)],
            'reason' => ['nullable', 'string', 'max:1000'],
        ]);
        $this->ensureStaffMember($establishment, $staffMember);

        $record = DB::transaction(function () use ($establishment, $request, $staffMember, $validated): StaffPresence {

            $establishment->staffMembers()->whereKey($staffMember->getKey())->lockForUpdate()->firstOrFail();
            $record = StaffPresence::query()
                ->where('establishment_id', $establishment->getKey())
                ->where('staff_member_id', $staffMember->getKey())
                ->where('date', $validated['date'])
                ->lockForUpdate()
                ->first();
            $before = $record === null ? null : $this->staffAuditValues($record);
            $status = $validated['status'];
            if ($record?->arrival !== null && in_array($status, ['absent', 'permission', 'conge'], true)) {
                throw ValidationException::withMessages(['status' => ['Impossible de déclarer une absence après le pointage d’arrivée.']]);
            }
            $justification = in_array($status, ['permission', 'conge'], true)
                ? 'acceptee'
                : ($status === 'absent' && filled($validated['reason'] ?? null) ? 'en_attente' : 'aucune');
            $attributes = [
                'establishment_id' => $establishment->getKey(),
                'staff_member_id' => $staffMember->getKey(),
                'date' => $validated['date'],
                'status' => $status,
                'justification' => $justification,
                'reason' => filled($validated['reason'] ?? null) ? trim($validated['reason']) : null,
                'method' => 'manuel',
                'recorded_by_user_id' => $request->user()?->getAuthIdentifier(),
                'recorded_at' => now(),
            ];
            $record ??= new StaffPresence;
            $record->fill($attributes)->save();
            $this->audit($establishment, $request->user(), 'personnel', $record->getKey(), $before === null ? 'created' : 'updated', $before, $this->staffAuditValues($record));

            return $record->load('staffMember.staffFunction');
        });

        return response()->json(['data' => $this->staffPresencePayload($record, $record->staffMember, $validated['date'], $record->status)]);
    }

    public function justifications(Request $request, Establishment $establishment): JsonResponse
    {
        $schoolYear = $this->currentSchoolYear($establishment);
        $allowedClassroomIds = $schoolYear === null ? null : app(TeacherAssignmentScope::class)->classroomIds($request->user(), $establishment, (int) $schoolYear->getKey());
        $students = $establishment->studentAttendances()
            ->with(['student', 'classroom'])
            ->when($allowedClassroomIds !== null, fn (Builder $query): Builder => $query->whereIn('classroom_id', $allowedClassroomIds))
            ->where('justification', '!=', 'aucune')
            ->get()
            ->map(fn (StudentAttendance $record): array => $this->studentJustificationPayload($record));
        $staff = ($allowedClassroomIds === null ? $establishment->staffPresences() : $establishment->staffPresences()->whereRaw('1 = 0'))
            ->with('staffMember.staffFunction')
            ->where('justification', '!=', 'aucune')
            ->get()
            ->map(fn (StaffPresence $record): array => $this->staffJustificationPayload($record));

        return response()->json([
            'data' => $students->concat($staff)
                ->sortByDesc(fn (array $row): string => $row['justification'] === 'en_attente' ? '1-'.$row['date'] : '0-'.$row['date'])
                ->values(),
        ]);
    }

    public function reviewJustification(Request $request, Establishment $establishment, int $id): Response
    {
        $validated = $request->validate([
            'kind' => ['required', Rule::in(['eleve', 'personnel'])],
            'decision' => ['required', Rule::in(['acceptee', 'rejetee'])],
        ]);

        DB::transaction(function () use ($establishment, $id, $request, $validated): void {
            if ($validated['kind'] === 'eleve') {
                $record = $establishment->studentAttendances()->whereKey($id)->lockForUpdate()->firstOrFail();
                $classroom = Classroom::query()->whereKey($record->classroom_id)->firstOrFail();
                $this->assertTeacherClassScope($request, $establishment, $classroom);
                $subjectType = 'eleve';
                $before = ['status' => $record->status, 'justification' => $record->justification];
            } else {
                abort_unless(app(TeacherAssignmentScope::class)->restrictedStaffMemberId($request->user(), $establishment) === null, Response::HTTP_FORBIDDEN);
                $record = $establishment->staffPresences()->whereKey($id)->lockForUpdate()->firstOrFail();
                $subjectType = 'personnel';
                $before = $this->staffAuditValues($record);
            }

            if ($record->justification !== 'en_attente') {
                throw ValidationException::withMessages(['decision' => ['Seul un justificatif en attente peut être traité.']]);
            }

            $record->update([
                'justification' => $validated['decision'],
                'recorded_by_user_id' => $request->user()?->getAuthIdentifier(),
                'recorded_at' => now(),
            ]);
            $after = $subjectType === 'personnel'
                ? $this->staffAuditValues($record)
                : ['status' => $record->status, 'justification' => $record->justification];
            $this->audit($establishment, $request->user(), $subjectType, $record->getKey(), 'reviewed', $before, $after);
        });

        return response()->noContent();
    }

    private function ensureCurrentClassroom(Establishment $establishment, Classroom $classroom): void
    {
        abort_unless(
            (string) $classroom->establishment_id === (string) $establishment->getKey()
                && $establishment->schoolYears()->whereKey($classroom->school_year_id)->where('is_current', true)->exists(),
            Response::HTTP_NOT_FOUND,
        );
    }

    private function assertTeacherClassScope(Request $request, Establishment $establishment, Classroom $classroom): void
    {
        abort_unless(
            app(TeacherAssignmentScope::class)->allows($request->user(), $establishment, (int) $classroom->school_year_id, (int) $classroom->getKey()),
            Response::HTTP_FORBIDDEN,
            'Votre rôle enseignant ne permet pas d’accéder à cette classe.',
        );
    }

    private function ensureStaffMember(Establishment $establishment, StaffMember $staffMember): void
    {
        abort_unless((string) $staffMember->establishment_id === (string) $establishment->getKey(), Response::HTTP_NOT_FOUND);
        abort_unless($staffMember->status !== 'parti', Response::HTTP_NOT_FOUND);
    }

    private function currentSchoolYear(Establishment $establishment): ?SchoolYear
    {
        return $establishment->schoolYears()->where('is_current', true)->first();
    }

    private function staffPresencePayload(?StaffPresence $record, StaffMember $staff, string $date, string $status): array
    {
        return [
            'id' => $record === null ? 'pending-'.$staff->getKey() : (string) $record->getKey(),
            'school_id' => (string) $staff->establishment_id,
            'staff_id' => (string) $staff->getKey(),
            'staff_name' => trim($staff->first_name.' '.$staff->last_name),
            'function_label' => $staff->staffFunction?->label ?? '',
            'scheduled_start' => substr((string) $staff->scheduled_start, 0, 5),
            'date' => $date,
            'arrival' => $record?->arrival === null ? null : substr((string) $record->arrival, 0, 5),
            'departure' => $record?->departure === null ? null : substr((string) $record->departure, 0, 5),
            'status' => $status,
            'justification' => $record?->justification ?? 'aucune',
            'reason' => $record?->reason,
            'method' => $record?->method ?? 'manuel',
            'recorded_by' => $record?->recordedBy?->name ?? '',
        ];
    }

    private function studentJustificationPayload(StudentAttendance $record): array
    {
        $student = $record->student;

        return [
            'id' => (string) $record->getKey(),
            'kind' => 'eleve',
            'person_name' => $student === null ? '' : trim($student->last_name.' '.$student->first_name),
            'context' => $record->classroom?->full_name ?? '',
            'date' => (string) $record->date,
            'status' => $record->status,
            'reason' => $record->reason,
            'attachment_name' => null,
            'justification' => $record->justification,
        ];
    }

    private function staffJustificationPayload(StaffPresence $record): array
    {
        $staff = $record->staffMember;

        return [
            'id' => (string) $record->getKey(),
            'kind' => 'personnel',
            'person_name' => $staff === null ? '' : trim($staff->last_name.' '.$staff->first_name),
            'context' => $staff?->staffFunction?->label ?? '',
            'date' => (string) $record->date,
            'status' => $record->status,
            'reason' => $record->reason,
            'justification' => $record->justification,
        ];
    }

    private function staffAuditValues(StaffPresence $record): array
    {
        return [
            'date' => (string) $record->date,
            'arrival' => $record->arrival === null ? null : substr((string) $record->arrival, 0, 5),
            'departure' => $record->departure === null ? null : substr((string) $record->departure, 0, 5),
            'status' => $record->status,
            'justification' => $record->justification,
        ];
    }

    private function audit(
        Establishment $establishment,
        ?User $actor,
        string $subjectType,
        int|string $subjectId,
        string $action,
        ?array $before,
        array $after,
    ): void {
        AttendanceAuditLog::query()->create([
            'establishment_id' => $establishment->getKey(),
            'actor_user_id' => $actor?->getAuthIdentifier(),
            'subject_type' => $subjectType,
            'subject_id' => $subjectId,
            'action' => $action,
            'before_values' => $before,
            'after_values' => $after,
        ]);
    }
}
