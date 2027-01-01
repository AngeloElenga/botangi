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
        Schema::create('school_fee_mobile_transactions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('establishment_id');
            $table->foreignId('student_enrollment_id');
            $table->foreignId('parent_user_id')->nullable();
            $table->foreignId('receipt_id')->nullable()->unique('school_mobile_receipt_unique');
            $table->string('reference', 40)->unique('school_mobile_reference_unique');
            $table->uuid('idempotency_key');
            $table->char('request_fingerprint', 64);
            $table->string('operator', 30);
            $table->string('payer_phone', 40);
            $table->decimal('amount', 14, 2);
            $table->string('currency', 3);
            $table->string('settlement_mode', 40);
            $table->string('gateway_driver', 30);
            $table->string('gateway_transaction_id')->nullable();
            $table->string('status', 40)->default('EN_ATTENTE_CONFIRMATION');
            $table->json('allocation_payload');
            $table->decimal('exchange_rate', 14, 6)->nullable();
            $table->date('exchange_rate_date')->nullable();
            $table->string('exchange_rate_scope', 30)->nullable();
            $table->string('remittance_status', 30)->default('A_REVERSER');
            $table->text('failure_reason')->nullable();
            $table->timestamp('confirmed_at')->nullable();
            $table->timestamps();

            $table->foreign('establishment_id', 'school_mobile_establishment_fk')->references('id')->on('establishments')->cascadeOnDelete();
            $table->foreign('student_enrollment_id', 'school_mobile_enrollment_fk')->references('id')->on('student_enrollments')->restrictOnDelete();
            $table->foreign('parent_user_id', 'school_mobile_parent_fk')->references('id')->on('users')->nullOnDelete();
            $table->foreign('receipt_id', 'school_mobile_receipt_fk')->references('id')->on('student_fee_payments')->nullOnDelete();
            $table->unique(['parent_user_id', 'idempotency_key'], 'school_mobile_parent_idempotency_unique');
            $table->index(['establishment_id', 'status', 'created_at'], 'school_mobile_journal_idx');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('school_fee_mobile_transactions');
    }
};
