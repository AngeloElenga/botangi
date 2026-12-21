<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('student_fee_payment_allocations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_fee_payment_id')->constrained()->restrictOnDelete();
            $table->foreignId('student_fee_charge_id')->constrained()->restrictOnDelete();
            $table->decimal('amount_applied', 18, 2);
            $table->string('currency_applied', 3);
            $table->timestamps();
            $table->unique(['student_fee_payment_id', 'student_fee_charge_id'], 'fee_payment_allocations_payment_charge_unique');
            $table->index(['student_fee_charge_id', 'student_fee_payment_id'], 'fee_payment_allocations_charge_payment_idx');
        });

        DB::table('student_fee_payments')->orderBy('id')->each(function (object $payment): void {
            DB::table('student_fee_payment_allocations')->insert([
                'student_fee_payment_id' => $payment->id,
                'student_fee_charge_id' => $payment->student_fee_charge_id,
                'amount_applied' => $payment->amount_applied,
                'currency_applied' => $payment->currency_applied,
                'created_at' => $payment->created_at,
                'updated_at' => $payment->updated_at,
            ]);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('student_fee_payment_allocations');
    }
};
