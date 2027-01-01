<?php

namespace App\Services;

use App\Models\Establishment;
use Illuminate\Support\Facades\DB;

class ReceiptNumberGenerator
{
    /** @return array{sequence: int, receipt_no: string} */
    public function allocate(Establishment $establishment): array
    {
        $timestamp = now('Africa/Kinshasa');
        $existingMaximum = (int) $establishment->studentFeePayments()->max('receipt_sequence');

        DB::table('establishment_receipt_counters')->insertOrIgnore([
            'establishment_id' => $establishment->getKey(),
            'last_sequence' => $existingMaximum,
            'created_at' => $timestamp,
            'updated_at' => $timestamp,
        ]);

        $counter = DB::table('establishment_receipt_counters')
            ->where('establishment_id', $establishment->getKey())
            ->lockForUpdate()
            ->first();

        if ($counter === null) {
            throw new \RuntimeException('Le compteur de reçus scolaires est indisponible.');
        }

        $sequence = max((int) $counter->last_sequence, $existingMaximum) + 1;
        DB::table('establishment_receipt_counters')
            ->where('id', $counter->id)
            ->update(['last_sequence' => $sequence, 'updated_at' => $timestamp]);

        $prefix = strtoupper(trim((string) $establishment->matricule_prefix));
        if ($prefix === '') {
            $prefix = EstablishmentCodeGenerator::matriculePrefix($establishment->name);
        }

        return ['sequence' => $sequence, 'receipt_no' => sprintf('%s-R%05d', $prefix, $sequence)];
    }
}
