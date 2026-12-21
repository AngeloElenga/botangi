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
            $table->string('student_name_snapshot')->nullable()->after('student_id');
            $table->string('student_matricule_snapshot', 64)->nullable()->after('student_name_snapshot');
            $table->string('class_name_snapshot', 180)->nullable()->after('student_matricule_snapshot');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('student_fee_payments', function (Blueprint $table) {
            $table->dropColumn(['student_name_snapshot', 'student_matricule_snapshot', 'class_name_snapshot']);
        });
    }
};
