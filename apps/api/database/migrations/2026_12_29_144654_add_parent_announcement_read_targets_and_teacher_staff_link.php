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
        Schema::table('school_announcements', function (Blueprint $table): void {
            $table->string('target_type', 24)->default('school')->after('audience');
            $table->json('target_ids')->nullable()->after('target_type');
        });

        Schema::table('user_establishment_roles', function (Blueprint $table): void {
            $table->foreignId('staff_member_id')->nullable()->after('establishment_id')->constrained()->nullOnDelete();
        });

        Schema::create('communique_reads', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('communique_id')->constrained('school_announcements')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->timestamp('read_at');
            $table->timestamps();
            $table->unique(['communique_id', 'user_id'], 'communique_reads_announcement_user_unique');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('communique_reads');

        Schema::table('user_establishment_roles', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('staff_member_id');
        });

        Schema::table('school_announcements', function (Blueprint $table): void {
            $table->dropColumn(['target_ids', 'target_type']);
        });
    }
};
