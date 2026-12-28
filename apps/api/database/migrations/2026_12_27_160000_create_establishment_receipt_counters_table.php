<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('establishment_receipt_counters', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('establishment_id')->unique()->constrained()->restrictOnDelete();
            $table->unsignedInteger('last_sequence')->default(0);
            $table->timestamps();
        });

        DB::table('student_fee_payments')
            ->select('establishment_id')
            ->selectRaw('MAX(receipt_sequence) as last_sequence')
            ->groupBy('establishment_id')
            ->get()
            ->each(function (object $row): void {
                DB::table('establishment_receipt_counters')->insert([
                    'establishment_id' => $row->establishment_id,
                    'last_sequence' => (int) $row->last_sequence,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            });
    }

    public function down(): void
    {
        Schema::dropIfExists('establishment_receipt_counters');
    }
};
