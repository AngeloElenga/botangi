<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('student_fee_payments', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('establishment_id')->constrained()->restrictOnDelete();
            $table->foreignId('school_year_id')->constrained()->restrictOnDelete();
            $table->foreignId('school_fee_id')->constrained()->restrictOnDelete();
            $table->foreignId('student_fee_charge_id')->constrained()->restrictOnDelete();
            $table->foreignId('student_id')->constrained()->restrictOnDelete();
            $table->string('receipt_no', 64)->unique();
            $table->uuid('idempotency_key');
            $table->string('request_fingerprint', 64);
            $table->decimal('amount_received', 18, 2);
            $table->string('currency_received', 3);
            $table->decimal('amount_applied', 18, 2);
            $table->string('currency_applied', 3);
            $table->decimal('exchange_rate', 18, 6)->nullable();
            $table->date('exchange_rate_date')->nullable();
            $table->string('exchange_rate_scope', 32)->nullable();
            $table->string('channel', 32);
            $table->string('reference', 120)->nullable();
            $table->string('status', 16)->default('valide');
            $table->timestamp('paid_at');
            $table->foreignId('recorded_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('cancelled_at')->nullable();
            $table->foreignId('cancelled_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('cancel_reason', 1000)->nullable();
            $table->timestamps();
            $table->unique(['establishment_id', 'idempotency_key'], 'student_fee_payments_idempotency_unique');
            $table->index(['establishment_id', 'paid_at', 'status'], 'student_fee_payments_report_idx');
            $table->index(['student_fee_charge_id', 'status'], 'student_fee_payments_charge_idx');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('student_fee_payments');
    }
};
