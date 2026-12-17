<?php

namespace App\Http\Middleware;

use App\Models\Establishment;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureSubscriptionAccess
{
    /**
     * Require a current trial or paid period before serving school data.
     * Billing endpoints remain accessible so an expired customer can renew.
     *
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $routeValue = $request->route('establishment');
        $establishment = $routeValue instanceof Establishment
            ? $routeValue
            : Establishment::query()->find($routeValue);

        if ($establishment === null) {
            return $next($request);
        }

        $subscription = $establishment->subscriptions()
            ->latest()
            ->first();

        if ($subscription === null) {
            return $next($request);
        }

        $hasAccess = match ($subscription->status) {
            'trialing' => $subscription->trial_ends_at !== null && $subscription->trial_ends_at->isFuture(),
            'active' => $subscription->current_period_ends_at !== null && $subscription->current_period_ends_at->isFuture(),
            default => false,
        };

        if (! $hasAccess) {
            if (in_array($subscription->status, ['trialing', 'active'], true)) {
                $subscription->update(['status' => 'expired']);
            }

            return response()->json([
                'message' => 'La période d’essai ou d’abonnement de cet établissement est terminée. Choisissez une offre et effectuez le règlement pour continuer.',
                'code' => 'subscription_required',
            ], Response::HTTP_PAYMENT_REQUIRED);
        }

        return $next($request);
    }
}
