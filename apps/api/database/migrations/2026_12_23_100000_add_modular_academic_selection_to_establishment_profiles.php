<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('establishment_profiles', function (Blueprint $table): void {
            $table->json('academic_modules')->nullable();
            $table->json('academic_options')->nullable();
            $table->json('custom_academic_options')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('establishment_profiles', function (Blueprint $table): void {
            $table->dropColumn(['academic_modules', 'academic_options', 'custom_academic_options']);
        });
    }
};
