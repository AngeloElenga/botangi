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
        Schema::table('students', function (Blueprint $table): void {
            $table->uuid('registration_key')->nullable()->after('matricule');
            $table->char('registration_fingerprint', 64)->nullable()->after('registration_key');
            $table->unique(['establishment_id', 'registration_key'], 'students_establishment_registration_key_unique');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('students', function (Blueprint $table): void {
            $table->dropUnique('students_establishment_registration_key_unique');
            $table->dropColumn(['registration_key', 'registration_fingerprint']);
        });
    }
};
