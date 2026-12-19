<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('student_fee_charges', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('establishment_id')->constrained()->restrictOnDelete();
            $table->foreignId('school_year_id')->constrained()->restrictOnDelete();
            $table->foreignId('school_fee_id')->constrained()->restrictOnDelete();
            $table->foreignId('student_id')->constrained()->restrictOnDelete();
            $table->foreignId('student_enrollment_id')->nullable()->constrained()->nullOnDelete();
            $table->decimal('amount', 18, 2);
            $table->decimal('discount', 18, 2)->default(0);
            $table->string('currency', 3);
            $table->timestamps();
            $table->unique(['school_fee_id', 'student_id'], 'student_fee_charge_fee_student_unique');
            $table->index(['establishment_id', 'student_id', 'school_year_id'], 'student_fee_charge_student_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('student_fee_charges');
    }
};
