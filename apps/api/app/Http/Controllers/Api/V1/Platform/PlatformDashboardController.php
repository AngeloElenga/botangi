<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Http\Controllers\Controller;
use App\Models\Establishment;
use App\Models\EstablishmentSubscription;
use App\Models\Organization;
use App\Models\Student;
use Illuminate\Http\JsonResponse;

class PlatformDashboardController extends Controller
{
    public function show(): JsonResponse
    {
        $subscriptions = EstablishmentSubscription::query()
            ->selectRaw('status, COUNT(*) as total')
            ->groupBy('status')
            ->pluck('total', 'status');

        $activeStudents = Student::query()
            ->where('status', 'actif')
            ->whereHas('enrollments', fn ($query) => $query
                ->where('is_current', true)
                ->whereHas('schoolYear', fn ($yearQuery) => $yearQuery->where('is_current', true)))
            ->count();

        return response()->json([
            'data' => [
                'organizations_count' => Organization::query()->count(),
                'establishments_count' => Establishment::query()->count(),
                'active_students_count' => $activeStudents,
                'subscriptions' => [
                    'trialing' => (int) ($subscriptions['trialing'] ?? 0),
                    'active' => (int) ($subscriptions['active'] ?? 0),
                    'pending_payment' => (int) ($subscriptions['pending_payment'] ?? 0),
                    'pending_verification' => (int) ($subscriptions['pending_verification'] ?? 0),
                    'expired' => (int) ($subscriptions['expired'] ?? 0),
                ],
            ],
        ]);
    }
}
