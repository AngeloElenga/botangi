<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\CashMovement;
use App\Models\Establishment;
use App\Models\Expense;
use App\Models\Organization;
use App\Models\Role;
use App\Models\SchoolYear;
use App\Models\StudentEnrollment;
use App\Models\TeacherCourseAttendance;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DashboardController extends Controller
{
    public function establishment(Request $request, Establishment $establishment): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $permissions = [
            'finance.view' => $this->hasEstablishmentPermission($user, $establishment, 'finance.view'),
            'expenses.view' => $this->hasEstablishmentPermission($user, $establishment, 'expenses.view'),
            'cash.view' => $this->hasEstablishmentPermission($user, $establishment, 'cash.view'),
        ];

        return response()->json(['data' => $this->establishmentSummary($establishment, $permissions)]);
    }

    public function organization(Request $request, Organization $organization): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $permissions = [
            'finance.view' => $this->hasPermissionOnRoles(
                $user->organizationRoles(), 'user_organization_roles', 'organization_id', $organization->getKey(), Role::SCOPE_ORGANIZATION, 'finance.view',
            ),
            'expenses.view' => $this->hasPermissionOnRoles(
                $user->organizationRoles(), 'user_organization_roles', 'organization_id', $organization->getKey(), Role::SCOPE_ORGANIZATION, 'expenses.view',
            ),
            'cash.view' => $this->hasPermissionOnRoles(
                $user->organizationRoles(), 'user_organization_roles', 'organization_id', $organization->getKey(), Role::SCOPE_ORGANIZATION, 'cash.view',
            ),
        ];
        $establishments = $organization->establishments()->orderBy('name')->get();
        $summaries = $establishments->map(fn (Establishment $establishment): array => [
            'id' => (string) $establishment->getKey(),
            'name' => $establishment->name,
            ...$this->establishmentSummary($establishment, $permissions),
        ])->values();

        $students = $summaries->sum('students');
        $present = $summaries->sum('attendance.present');
        $attendanceExpected = $summaries->sum('attendance.expected');
        $finance = $permissions['finance.view'] ? $this->zeroCurrencyTotals() : null;

        if ($finance !== null) {
            foreach (['USD', 'CDF'] as $currency) {
                foreach (['expected', 'collected', 'outstanding'] as $key) {
                    $finance[$currency][$key] = round((float) $summaries->sum("finance.$currency.$key"), 2);
                }
            }
        }

        return response()->json([
            'data' => [
                'establishments_count' => $establishments->count(),
                'students' => $students,
                'attendance' => [
                    'present' => $present,
                    'expected' => $attendanceExpected,
                    'rate' => $attendanceExpected > 0 ? round(($present / $attendanceExpected) * 100, 1) : null,
                ],
                'finance' => $finance,
                'establishments' => $summaries,
            ],
        ]);
    }

    /** @return array<string, mixed> */
    private function establishmentSummary(Establishment $establishment, array $permissions): array
    {
        $year = $establishment->schoolYears()->where('is_current', true)->first();
        $today = now()->toDateString();

        $enrollments = $year instanceof SchoolYear
            ? $year->studentEnrollments()->where('is_current', true)->whereHas('student', fn (Builder $query): Builder => $query->where('status', 'actif'))
            : StudentEnrollment::query()->whereRaw('1 = 0');

        $students = (clone $enrollments)->count();
        $girls = (clone $enrollments)->whereHas('student', fn (Builder $query): Builder => $query->where('gender', 'F'))->count();

        $studentAttendance = $year instanceof SchoolYear
            ? $establishment->studentAttendances()->where('school_year_id', $year->getKey())->whereDate('date', $today)->get(['status', 'justification', 'classroom_id'])
            : collect();
        $staff = $establishment->staffMembers()->where('status', '!=', 'parti');
        $staffCount = (clone $staff)->count();
        $staffPresence = $establishment->staffPresences()->whereDate('date', $today)->get(['status', 'justification']);
        $teacherSessions = TeacherCourseAttendance::query()
            ->where('establishment_id', $establishment->getKey())
            ->whereDate('date', $today)
            ->get(['status']);

        $finance = $permissions['finance.view'] ? $this->feeTotals($establishment, $year) : null;
        $pendingExpenses = $permissions['expenses.view']
            ? $establishment->expenses()
                ->where('status', Expense::STATUS_PENDING)
                ->selectRaw('currency, COUNT(*) as total_count, SUM(amount) as total_amount')
                ->groupBy('currency')
                ->get()
                ->keyBy('currency')
            : null;
        $cashBalances = $permissions['cash.view'] ? $this->cashBalances($establishment) : null;

        $presentToday = $studentAttendance->whereIn('status', ['present', 'retard'])->count();

        return [
            'students' => $students,
            'students_total' => $students,
            'girls' => $girls,
            'staff' => $staffCount,
            'staff_present' => $staffPresence->whereIn('status', ['present', 'retard'])->count(),
            'staff_expected' => $staffPresence->count(),
            'staff_absent' => $staffPresence->where('status', 'absent')->count(),
            'classes_total' => $year instanceof SchoolYear ? $year->classrooms()->count() : 0,
            'classes_with_roll' => $studentAttendance->pluck('classroom_id')->unique()->count(),
            'attendance' => [
                'present' => $presentToday,
                'absent' => $studentAttendance->where('status', 'absent')->count(),
                'late' => $studentAttendance->where('status', 'retard')->count(),
                'expected' => $studentAttendance->count(),
                'rate' => $studentAttendance->isNotEmpty() ? round(($presentToday / $studentAttendance->count()) * 100, 1) : null,
            ],
            'finance' => $finance,
            'expenses_pending' => $pendingExpenses === null ? null : [
                'count' => (int) $pendingExpenses->sum('total_count'),
                'USD' => round((float) ($pendingExpenses->get('USD')?->total_amount ?? 0), 2),
                'CDF' => round((float) ($pendingExpenses->get('CDF')?->total_amount ?? 0), 2),
            ],
            'cash_balance' => $cashBalances,
            'pending_justifications' => ($year instanceof SchoolYear
                ? $establishment->studentAttendances()->where('school_year_id', $year->getKey())->where('justification', 'en_attente')->count()
                : 0) + $establishment->staffPresences()->where('justification', 'en_attente')->count(),
            'sessions_today' => $teacherSessions->count(),
            'sessions_missing' => $teacherSessions->where('status', 'non_renseignee')->count(),
            'sessions_teacher_absent' => $teacherSessions->where('status', 'absent')->count(),
            'school_year' => $year?->label,
        ];
    }

    private function hasEstablishmentPermission(User $user, Establishment $establishment, string $permission): bool
    {
        if ($this->hasPermissionOnRoles(
            $user->establishmentRoles(), 'user_establishment_roles', 'establishment_id', $establishment->getKey(), Role::SCOPE_ESTABLISHMENT, $permission,
        )) {
            return true;
        }

        return $this->hasPermissionOnRoles(
            $user->organizationRoles(), 'user_organization_roles', 'organization_id', $establishment->organization_id, Role::SCOPE_ORGANIZATION, $permission,
        );
    }

    private function hasPermissionOnRoles(
        BelongsToMany $roles,
        string $pivotTable,
        string $scopeColumn,
        int|string $scopeId,
        string $roleScope,
        string $permission,
    ): bool {
        $now = now();

        return $roles
            ->where('roles.scope', $roleScope)
            ->whereHas('permissions', fn (Builder $query): Builder => $query->where('permissions.code', $permission))
            ->wherePivot($scopeColumn, $scopeId)
            ->wherePivotNull('revoked_at')
            ->wherePivot('valid_from', '<=', $now)
            ->where(fn (Builder $query): Builder => $query->whereNull($pivotTable.'.valid_until')->orWhere($pivotTable.'.valid_until', '>', $now))
            ->exists();
    }

    /** @return array<string, array{expected: float, collected: float, outstanding: float}> */
    private function feeTotals(Establishment $establishment, ?SchoolYear $year): array
    {
        $totals = $this->zeroCurrencyTotals();
        if (! $year instanceof SchoolYear) {
            return $totals;
        }

        $charges = $establishment->studentFeeCharges()
            ->where('school_year_id', $year->getKey())
            ->whereNull('superseded_at')
            ->withSum('adjustments as adjustment_amount', 'amount')
            ->withSum(['paymentAllocations as paid_amount' => fn (Builder $query): Builder => $query
                ->whereHas('payment', fn (Builder $payment): Builder => $payment->where('status', 'valide'))], 'amount_applied')
            ->get();

        foreach ($charges as $charge) {
            if (! isset($totals[$charge->currency])) {
                continue;
            }

            $due = max(0, (float) $charge->amount - (float) $charge->discount - (float) ($charge->adjustment_amount ?? 0));
            $paid = (float) ($charge->paid_amount ?? 0);
            $totals[$charge->currency]['expected'] += $due;
            $totals[$charge->currency]['collected'] += $paid;
        }

        foreach ($totals as $currency => $amounts) {
            $due = round($amounts['expected'], 2);
            $paid = round($amounts['collected'], 2);
            $totals[$currency] = [
                'expected' => $due,
                'collected' => $paid,
                'outstanding' => round(max(0, $due - $paid), 2),
            ];
        }

        return $totals;
    }

    /** @return array{USD: float, CDF: float} */
    private function cashBalances(Establishment $establishment): array
    {
        $totals = ['USD' => 0.0, 'CDF' => 0.0];
        $boxes = $establishment->cashboxes()->where('status', 'ouverte')->get();
        $netByBox = CashMovement::query()
            ->whereIn('cashbox_id', $boxes->modelKeys())
            ->where('status', 'valide')
            ->where('source', '!=', 'ouverture')
            ->selectRaw("cashbox_id, SUM(CASE WHEN direction = 'entree' THEN amount ELSE -amount END) as net_amount")
            ->groupBy('cashbox_id')
            ->pluck('net_amount', 'cashbox_id');

        foreach ($boxes as $box) {
            if (isset($totals[$box->currency])) {
                $totals[$box->currency] += (float) $box->opening_balance + (float) ($netByBox->get($box->getKey()) ?? 0);
            }
        }

        return ['USD' => round($totals['USD'], 2), 'CDF' => round($totals['CDF'], 2)];
    }

    /** @return array{USD: array{expected: float, collected: float, outstanding: float}, CDF: array{expected: float, collected: float, outstanding: float}} */
    private function zeroCurrencyTotals(): array
    {
        return [
            'USD' => ['expected' => 0.0, 'collected' => 0.0, 'outstanding' => 0.0],
            'CDF' => ['expected' => 0.0, 'collected' => 0.0, 'outstanding' => 0.0],
        ];
    }
}
