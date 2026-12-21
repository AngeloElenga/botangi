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
        Schema::table('student_fee_payments', function (Blueprint $table): void {
            $table->foreignId('cashbox_id')->nullable()->after('student_id')->constrained()->restrictOnDelete();
            $table->index(['establishment_id', 'cashbox_id'], 'student_fee_payments_cashbox_idx');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('student_fee_payments', function (Blueprint $table): void {
            $table->dropIndex('student_fee_payments_cashbox_idx');
            $table->dropConstrainedForeignId('cashbox_id');
        });
    }
};
