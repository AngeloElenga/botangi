<?php

namespace App\Console\Commands;

use App\Models\AcademicPeriod;
use App\Models\User;
use App\Notifications\AcademicPeriodClosingNotification;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

class ProcessAcademicPeriods
{
    public function handle(): void
    {
        $candidates = AcademicPeriod::query()
            ->with('schoolYear.establishment')
            ->where('is_active', true)
            ->where('is_open', true)
            ->whereNotNull('end_date')
            ->get(['id', 'school_year_id', 'parent_id', 'type', 'is_active', 'end_date']);

        foreach ($candidates as $candidate) {
            $timezone = $candidate->schoolYear->establishment->timezone ?: 'Africa/Kinshasa';
            $today = CarbonImmutable::today($timezone);
            $candidateEndDate = $this->dateInTimezone($candidate, $timezone);

            if ($candidateEndDate->greaterThan($today->addDays(3))) {
                continue;
            }

            DB::transaction(function () use ($candidate, $timezone): void {
                $period = AcademicPeriod::query()
                    ->with('schoolYear.establishment')
                    ->whereKey($candidate->id)
                    ->lockForUpdate()
                    ->first();

                if (! $period instanceof AcademicPeriod || ! $period->is_active || ! $period->is_open) {
                    return;
                }

                $schoolTimezone = $period->schoolYear->establishment->timezone ?: $timezone;
                $today = CarbonImmutable::today($schoolTimezone);
                $endDate = $this->dateInTimezone($period, $schoolTimezone);

                if (
                    $period->closing_notice_sent_at === null
                    && $endDate->greaterThanOrEqualTo($today)
                    && $endDate->lessThanOrEqualTo($today->addDays(3))
                ) {
                    $establishmentId = $period->schoolYear->establishment_id;
                    $eligibleUserIds = DB::table('user_establishment_roles')
                        ->select('user_id')
                        ->where('establishment_id', $establishmentId)
                        ->whereNull('revoked_at')
                        ->where(function ($validity): void {
                            $validity->whereNull('valid_from')->orWhere('valid_from', '<=', now());
                        })
                        ->where(function ($validity): void {
                            $validity->whereNull('valid_until')->orWhere('valid_until', '>=', now());
                        });

                    $users = User::query()
                        ->where('is_active', true)
                        ->whereIn('id', $eligibleUserIds)
                        ->get();

                    $daysRemaining = (int) $today->diffInDays($endDate);

                    foreach ($users as $user) {
                        $user->notify(new AcademicPeriodClosingNotification($period, $daysRemaining));
                    }

                    if ($users->isNotEmpty()) {
                        $period->forceFill(['closing_notice_sent_at' => now()])->save();
                    }
                }

                if ($endDate->lessThanOrEqualTo($today)) {
                    $period->forceFill([
                        'is_open' => false,
                        'closed_at' => now(),
                        'closure_type' => 'automatique',
                    ])->save();

                    if ($period->type === 'SEMESTRE') {
                        $period->children()
                            ->where('is_open', true)
                            ->update([
                                'is_open' => false,
                                'closed_at' => now(),
                                'closure_type' => 'automatique',
                            ]);
                    }
                }
            });
        }
    }

    private function dateInTimezone(AcademicPeriod $period, string $timezone): CarbonImmutable
    {
        return CarbonImmutable::createFromFormat(
            '!Y-m-d',
            (string) $period->getRawOriginal('end_date'),
            $timezone,
        );
    }
}
