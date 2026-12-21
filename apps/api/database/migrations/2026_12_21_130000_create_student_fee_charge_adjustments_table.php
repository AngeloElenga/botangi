<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('student_fee_charge_adjustments', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('student_fee_charge_id')->constrained()->restrictOnDelete();
            $table->string('entry_type', 24);
            $table->decimal('amount', 18, 2);
            $table->text('reason');
            $table->foreignId('created_by_user_id')->constrained('users')->restrictOnDelete();
            $table->foreignId('reversal_of_discount_id')->nullable()
                ->constrained('student_fee_charge_adjustments')->restrictOnDelete();
            $table->timestamp('created_at')->useCurrent();
            $table->unique('reversal_of_discount_id', 'fee_charge_adjustment_reversal_unique');
            $table->index(['student_fee_charge_id', 'created_at'], 'fee_charge_adjustments_charge_date_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('student_fee_charge_adjustments');
    }
};
