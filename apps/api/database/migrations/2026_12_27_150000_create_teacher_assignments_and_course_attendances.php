<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('teacher_assignments', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('establishment_id')->constrained()->restrictOnDelete();
            $table->foreignId('school_year_id')->constrained()->restrictOnDelete();
            $table->foreignId('classroom_id')->constrained()->restrictOnDelete();
            $table->foreignId('academic_course_id')->constrained()->restrictOnDelete();
            $table->foreignId('staff_member_id')->constrained()->restrictOnDelete();
            $table->unsignedTinyInteger('day_of_week');
            $table->time('start_time');
            $table->time('end_time');
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->index(['establishment_id', 'school_year_id', 'day_of_week', 'is_active'], 'teacher_assignments_schedule_idx');
            $table->unique(
                ['school_year_id', 'classroom_id', 'academic_course_id', 'staff_member_id', 'day_of_week', 'start_time'],
                'teacher_assignments_slot_unique',
            );
        });

        Schema::create('teacher_course_attendances', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('establishment_id')->constrained()->restrictOnDelete();
            $table->foreignId('teacher_assignment_id')->constrained()->restrictOnDelete();
            $table->date('date');
            $table->string('status', 32)->default('non_renseignee');
            $table->foreignId('recorded_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->unique(['teacher_assignment_id', 'date'], 'teacher_course_attendance_day_unique');
            $table->index(['establishment_id', 'date'], 'teacher_course_attendance_est_date_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('teacher_course_attendances');
        Schema::dropIfExists('teacher_assignments');
    }
};
