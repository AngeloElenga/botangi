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
        Schema::create('student_attendances', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('establishment_id')->constrained()->restrictOnDelete();
            $table->foreignId('school_year_id')->constrained()->restrictOnDelete();
            $table->foreignId('classroom_id')->constrained()->restrictOnDelete();
            $table->foreignId('student_id')->constrained()->restrictOnDelete();
            $table->string('session_id', 64)->default('journee');
            $table->date('date');
            $table->string('status', 32);
            $table->string('justification', 32)->default('aucune');
            $table->text('reason')->nullable();
            $table->string('attachment_path')->nullable();
            $table->foreignId('recorded_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('recorded_at');
            $table->timestamps();
            $table->unique(
                ['establishment_id', 'student_id', 'date', 'session_id'],
                'student_attendance_daily_unique',
            );
            $table->index(['establishment_id', 'classroom_id', 'date'], 'student_attendance_class_date_idx');
            $table->index(['establishment_id', 'school_year_id', 'date', 'status'], 'student_attendance_year_status_idx');
        });

        Schema::create('staff_presences', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('establishment_id')->constrained()->restrictOnDelete();
            $table->foreignId('staff_member_id')->constrained()->restrictOnDelete();
            $table->date('date');
            $table->time('arrival')->nullable();
            $table->time('departure')->nullable();
            $table->string('status', 32);
            $table->string('justification', 32)->default('aucune');
            $table->text('reason')->nullable();
            $table->string('method', 32)->default('manuel');
            $table->foreignId('recorded_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('recorded_at');
            $table->timestamps();
            $table->unique(['establishment_id', 'staff_member_id', 'date'], 'staff_presence_daily_unique');
            $table->index(['establishment_id', 'date', 'status'], 'staff_presence_date_status_idx');
        });

        Schema::create('attendance_audit_logs', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('establishment_id')->constrained()->restrictOnDelete();
            $table->foreignId('actor_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('subject_type', 32);
            $table->unsignedBigInteger('subject_id');
            $table->string('action', 32);
            $table->json('before_values')->nullable();
            $table->json('after_values');
            $table->timestamps();
            $table->index(['establishment_id', 'subject_type', 'subject_id'], 'attendance_audit_subject_idx');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('attendance_audit_logs');
        Schema::dropIfExists('staff_presences');
        Schema::dropIfExists('student_attendances');
    }
};
