<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('student_fee_charges', function (Blueprint $table): void {
            $table->timestamp('superseded_at')->nullable()->after('currency');
            $table->index(['school_year_id', 'student_id', 'superseded_at'], 'student_fee_charges_active_student_idx');
        });
    }

    public function down(): void
    {
        Schema::table('student_fee_charges', function (Blueprint $table): void {
            $table->dropIndex('student_fee_charges_active_student_idx');
            $table->dropColumn('superseded_at');
        });
    }
};
