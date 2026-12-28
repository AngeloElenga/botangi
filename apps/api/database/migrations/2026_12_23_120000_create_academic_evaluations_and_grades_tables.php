<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('academic_evaluations', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('establishment_id')->constrained()->restrictOnDelete();
            $table->foreignId('school_year_id')->constrained()->restrictOnDelete();
            $table->foreignId('classroom_id')->constrained()->restrictOnDelete();
            $table->foreignId('academic_course_id')->constrained()->restrictOnDelete();
            $table->foreignId('academic_period_id')->constrained()->restrictOnDelete();
            $table->foreignId('created_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('validated_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('type_label', 120);
            $table->string('label', 160);
            $table->decimal('max_score', 8, 2);
            $table->date('assessment_date');
            $table->string('status', 16)->default('brouillon');
            $table->timestamp('validated_at')->nullable();
            $table->timestamps();
            $table->index(['establishment_id', 'school_year_id', 'classroom_id', 'academic_period_id'], 'academic_evaluations_scope_idx');
        });

        Schema::create('academic_grades', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('academic_evaluation_id')->constrained()->restrictOnDelete();
            $table->foreignId('student_id')->constrained()->restrictOnDelete();
            $table->foreignId('recorded_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->decimal('score', 8, 2)->nullable();
            $table->timestamps();
            $table->unique(['academic_evaluation_id', 'student_id'], 'academic_grades_evaluation_student_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('academic_grades');
        Schema::dropIfExists('academic_evaluations');
    }
};
