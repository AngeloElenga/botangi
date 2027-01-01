<?php

namespace App\Services;

use App\Models\Derogation;
use App\Models\StudentEnrollment;
use App\Models\StudentFeeCharge;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class FinancialDerogationService
{
    public function expireApproved(): int
    {
        return Derogation::query()
            ->where('status', 'APPROUVEE')
            ->whereNotNull('approved_expiry_date')
            ->whereDate('approved_expiry_date', '<', now('Africa/Kinshasa')->toDateString())
            ->update(['status' => 'EXPIREE', 'updated_at' => now()]);
    }

    public function honorIfSettled(StudentEnrollment $enrollment): bool
    {
        return DB::transaction(function () use ($enrollment): bool {
            $charges = StudentFeeCharge::query()
                ->where('student_enrollment_id', $enrollment->getKey())
                ->whereNull('superseded_at')
                ->withSum('adjustments as adjustment_amount', 'amount')
                ->withSum(['paymentAllocations as paid_amount' => fn ($query) => $query
                    ->whereHas('payment', fn ($paymentQuery) => $paymentQuery->where('status', 'valide'))], 'amount_applied')
                ->lockForUpdate()
                ->get();

            if ($charges->isEmpty() || $charges->contains(fn (StudentFeeCharge $charge): bool => $this->remaining($charge) > 0.009)) {
                return false;
            }

            $updated = $enrollment->derogations()
                ->where('status', 'APPROUVEE')
                ->where(fn ($query) => $query->whereNull('approved_expiry_date')->orWhereDate('approved_expiry_date', '>=', now('Africa/Kinshasa')->toDateString()))
                ->update(['status' => 'HONOREE', 'updated_at' => now()]);

            return $updated > 0;
        }, 3);
    }

    /** @return Collection<int, Derogation> */
    public function activeFor(StudentEnrollment $enrollment): Collection
    {
        $this->expireApproved();

        return $enrollment->derogations()
            ->where('status', 'APPROUVEE')
            ->where(fn ($query) => $query->whereNull('approved_expiry_date')->orWhereDate('approved_expiry_date', '>=', now('Africa/Kinshasa')->toDateString()))
            ->orderByDesc('reviewed_at')
            ->get();
    }

    private function remaining(StudentFeeCharge $charge): float
    {
        return round(
            (float) $charge->amount
            - (float) $charge->discount
            - (float) ($charge->adjustment_amount ?? 0)
            - (float) ($charge->paid_amount ?? 0),
            2,
        );
    }
}
