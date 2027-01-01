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
        Schema::table('derogations', function (Blueprint $table) {
            $table->foreignId('establishment_id')->after('id');
            $table->foreignId('school_year_id');
            $table->foreignId('student_enrollment_id');
            $table->foreignId('requester_user_id')->nullable();
            $table->string('request_channel', 30);
            $table->string('subject', 40);
            $table->text('reason');
            $table->string('attachment_path')->nullable();
            $table->date('promised_payment_date')->nullable();
            $table->date('approved_expiry_date')->nullable();
            $table->string('status', 30)->default('EN_ATTENTE');
            $table->foreignId('reviewed_by_user_id')->nullable();
            $table->timestamp('reviewed_at')->nullable();
            $table->text('decision_comment')->nullable();

            $table->foreign('establishment_id', 'derogations_establishment_fk')->references('id')->on('establishments')->cascadeOnDelete();
            $table->foreign('school_year_id', 'derogations_school_year_fk')->references('id')->on('school_years')->restrictOnDelete();
            $table->foreign('student_enrollment_id', 'derogations_enrollment_fk')->references('id')->on('student_enrollments')->restrictOnDelete();
            $table->foreign('requester_user_id', 'derogations_requester_fk')->references('id')->on('users')->nullOnDelete();
            $table->foreign('reviewed_by_user_id', 'derogations_reviewer_fk')->references('id')->on('users')->nullOnDelete();
            $table->index(['establishment_id', 'status', 'created_at'], 'derogations_school_status_idx');
            $table->index(['student_enrollment_id', 'status'], 'derogations_enrollment_status_idx');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('derogations', function (Blueprint $table) {
            $table->dropIndex('derogations_school_status_idx');
            $table->dropIndex('derogations_enrollment_status_idx');
            $table->dropForeign('derogations_establishment_fk');
            $table->dropForeign('derogations_school_year_fk');
            $table->dropForeign('derogations_enrollment_fk');
            $table->dropForeign('derogations_requester_fk');
            $table->dropForeign('derogations_reviewer_fk');
            $table->dropColumn([
                'establishment_id', 'school_year_id', 'student_enrollment_id', 'requester_user_id',
                'request_channel', 'subject', 'reason', 'attachment_path', 'promised_payment_date',
                'approved_expiry_date', 'status', 'reviewed_by_user_id', 'reviewed_at', 'decision_comment',
            ]);
        });
    }
};
