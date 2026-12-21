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
        Schema::table('student_fee_payments', function (Blueprint $table) {
            $table->unsignedInteger('receipt_sequence')->nullable()->after('receipt_no');
            $table->dropUnique(['receipt_no']);
            $table->unique(['establishment_id', 'receipt_no'], 'student_fee_payments_establishment_receipt_unique');
            $table->unique(['establishment_id', 'school_year_id', 'receipt_sequence'], 'student_fee_payments_year_sequence_unique');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('student_fee_payments', function (Blueprint $table) {
            $table->dropUnique('student_fee_payments_establishment_receipt_unique');
            $table->dropUnique('student_fee_payments_year_sequence_unique');
            $table->dropColumn('receipt_sequence');
            $table->unique('receipt_no');
        });
    }
};
