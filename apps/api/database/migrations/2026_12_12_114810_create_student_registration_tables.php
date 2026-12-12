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
        Schema::create('guardians', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->nullable()->unique()->constrained()->nullOnDelete();
            $table->string('full_name', 255);
            $table->string('phone', 32);
            $table->string('email')->nullable();
            $table->string('profession')->nullable();
            $table->string('address')->nullable();
            $table->timestamps();
        });

        Schema::create('students', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('establishment_id')->constrained()->restrictOnDelete();
            $table->string('matricule', 64);
            $table->string('numero_officiel_etat', 64)->nullable();
            $table->string('last_name', 120);
            $table->string('post_name', 120)->nullable();
            $table->string('first_name', 120);
            $table->string('gender', 1);
            $table->date('birth_date');
            $table->string('birth_place')->nullable();
            $table->string('address')->nullable();
            $table->string('status', 32)->default('actif');
            $table->timestamps();
            $table->unique(['establishment_id', 'matricule'], 'students_establishment_matricule_unique');
            $table->index(['establishment_id', 'last_name', 'first_name'], 'students_establishment_name_idx');
        });

        Schema::create('guardian_student', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('guardian_id')->constrained()->restrictOnDelete();
            $table->foreignId('student_id')->constrained()->restrictOnDelete();
            $table->string('relation', 32);
            $table->boolean('is_primary')->default(false);
            $table->timestamps();
            $table->unique(['guardian_id', 'student_id'], 'guardian_student_pair_unique');
            $table->index(['student_id', 'is_primary'], 'guardian_student_primary_idx');
        });

        Schema::create('student_enrollments', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('establishment_id')->constrained()->restrictOnDelete();
            $table->foreignId('student_id')->constrained()->restrictOnDelete();
            $table->foreignId('school_year_id')->constrained()->restrictOnDelete();
            $table->foreignId('classroom_id')->constrained()->restrictOnDelete();
            $table->string('type', 32)->default('inscription');
            $table->boolean('is_current')->default(true);
            $table->date('enrolled_at');
            $table->text('note')->nullable();
            $table->timestamps();
            $table->index(['student_id', 'school_year_id', 'is_current'], 'student_enrollments_student_year_current_idx');
            $table->index(['establishment_id', 'school_year_id', 'classroom_id'], 'student_enrollments_class_idx');
        });

        Schema::create('student_matricule_counters', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('establishment_id')->constrained()->restrictOnDelete();
            $table->unsignedSmallInteger('entry_year');
            $table->unsignedSmallInteger('last_number')->default(0);
            $table->timestamps();
            $table->unique(['establishment_id', 'entry_year'], 'student_matricule_counter_year_unique');
        });

        Schema::create('student_status_changes', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('establishment_id')->constrained()->restrictOnDelete();
            $table->foreignId('student_id')->constrained()->restrictOnDelete();
            $table->foreignId('changed_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('previous_status', 32);
            $table->string('new_status', 32);
            $table->text('reason');
            $table->timestamp('changed_at');
            $table->timestamps();
            $table->index(['establishment_id', 'student_id', 'changed_at'], 'student_status_changes_scope_idx');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('student_status_changes');
        Schema::dropIfExists('student_matricule_counters');
        Schema::dropIfExists('student_enrollments');
        Schema::dropIfExists('guardian_student');
        Schema::dropIfExists('students');
        Schema::dropIfExists('guardians');
    }
};
