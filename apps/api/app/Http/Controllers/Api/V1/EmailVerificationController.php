<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\EstablishmentSubscription;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

class EmailVerificationController extends Controller
{
    public function __invoke(Request $request, string $id, string $hash): RedirectResponse
    {
        $user = User::query()->find($id);

        if (! $user instanceof User || ! hash_equals(sha1($user->getEmailForVerification()), $hash)) {
            abort(Response::HTTP_NOT_FOUND);
        }

        if (! $user->hasVerifiedEmail()) {
            DB::transaction(function () use ($user): void {
                $user->markEmailAsVerified();
                $user->forceFill(['requires_email_verification' => false])->save();

                $organizationIds = DB::table('user_organization_roles')
                    ->where('user_id', $user->getKey())
                    ->whereNull('revoked_at')
                    ->pluck('organization_id');

                $subscription = EstablishmentSubscription::query()
                    ->where('status', 'pending_verification')
                    ->whereHas('establishment', fn ($query) => $query->whereIn('organization_id', $organizationIds))
                    ->with('plan')
                    ->oldest()
                    ->first();

                if ($subscription === null) {
                    return;
                }

                $trialDays = $subscription->trial_days ?? $subscription->plan->trial_days;
                $startsAt = now();

                $subscription->forceFill([
                    'status' => $trialDays > 0 ? 'trialing' : 'pending_payment',
                    'trial_starts_at' => $trialDays > 0 ? $startsAt : null,
                    'trial_ends_at' => $trialDays > 0 ? $startsAt->copy()->addDays($trialDays) : null,
                ])->save();
            });
        }

        return redirect()->away(rtrim((string) config('services.frontend.url'), '/').'/login?verified=success');
    }
}
