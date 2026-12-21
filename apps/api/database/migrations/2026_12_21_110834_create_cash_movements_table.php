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
        Schema::create('cash_movements', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('establishment_id')->constrained()->restrictOnDelete();
            $table->foreignId('cashbox_id')->constrained()->restrictOnDelete();
            $table->string('direction', 16);
            $table->decimal('amount', 18, 2);
            $table->string('label', 180);
            $table->string('source', 32);
            $table->string('source_ref', 64)->nullable();
            $table->foreignId('student_fee_payment_id')->nullable()->constrained()->restrictOnDelete();
            $table->foreignId('recorded_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('status', 16)->default('valide');
            $table->timestamp('occurred_at');
            $table->timestamps();
            $table->unique('student_fee_payment_id', 'cash_movements_payment_unique');
            $table->index(['establishment_id', 'cashbox_id', 'occurred_at'], 'cash_movements_cashbox_date_idx');
            $table->index(['establishment_id', 'status', 'direction'], 'cash_movements_balance_idx');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('cash_movements');
    }
};
