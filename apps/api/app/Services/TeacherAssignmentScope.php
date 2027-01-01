<?php

namespace App\Services;

use App\Models\Establishment;
use App\Models\TeacherAssignment;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Carbon;

class TeacherAssignmentScope
{
    /**
     * Return the linked staff id for a teacher-only account, zero for an unlinked teacher,
     * and null when the account is not a teacher-only member of this establishment.
     */
    public function restrictedStaffMemberId(User $user, Establishment $establishment): ?int
    {
        $now = Carbon::now();
        $teacherRole = $user->establishmentRoles()
            ->where('roles.code', 'establishment.teacher')
            ->wherePivot('establishment_id', $establishment->getKey())
            ->wherePivotNull('revoked_at')
            ->wherePivot('valid_from', '<=', $now)
            ->where(fn (Builder $query): Builder => $query->whereNull('user_establishment_roles.valid_until')
                ->orWhere('user_establishment_roles.valid_until', '>', $now))
            ->first();

        if ($teacherRole === null) {
            return null;
        }

        $hasBroaderPedagogyRole = $user->establishmentRoles()
            ->where('roles.code', '!=', 'establishment.teacher')
            ->wherePivot('establishment_id', $establishment->getKey())
            ->wherePivotNull('revoked_at')
            ->wherePivot('valid_from', '<=', $now)
            ->where(fn (Builder $query): Builder => $query->whereNull('user_establishment_roles.valid_until')
                ->orWhere('user_establishment_roles.valid_until', '>', $now))
            ->whereHas('permissions', fn (Builder $query): Builder => $query->whereIn('permissions.code', ['pedagogy.manage', 'pedagogy.validate']))
            ->exists();

        if ($hasBroaderPedagogyRole) {
            return null;
        }

        return $teacherRole->pivot->staff_member_id === null ? 0 : (int) $teacherRole->pivot->staff_member_id;
    }

    /** @return list<int>|null Null means unrestricted; an empty list means unlinked teacher. */
    public function classroomIds(User $user, Establishment $establishment, int $schoolYearId): ?array
    {
        $staffMemberId = $this->restrictedStaffMemberId($user, $establishment);
        if ($staffMemberId === null) {
            return null;
        }
        if ($staffMemberId === 0) {
            return [];
        }

        return TeacherAssignment::query()
            ->where('establishment_id', $establishment->getKey())
            ->where('school_year_id', $schoolYearId)
            ->where('staff_member_id', $staffMemberId)
            ->where('is_active', true)
            ->distinct()
            ->pluck('classroom_id')
            ->map(fn ($id): int => (int) $id)
            ->all();
    }

    public function allows(User $user, Establishment $establishment, int $schoolYearId, int $classroomId, ?int $academicCourseId = null): bool
    {
        $staffMemberId = $this->restrictedStaffMemberId($user, $establishment);
        if ($staffMemberId === null) {
            return true;
        }
        if ($staffMemberId === 0) {
            return false;
        }

        return TeacherAssignment::query()
            ->where('establishment_id', $establishment->getKey())
            ->where('school_year_id', $schoolYearId)
            ->where('classroom_id', $classroomId)
            ->where('staff_member_id', $staffMemberId)
            ->where('is_active', true)
            ->when($academicCourseId !== null, fn (Builder $query): Builder => $query->where('academic_course_id', $academicCourseId))
            ->exists();
    }
}
