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
        Schema::table('establishment_profiles', function (Blueprint $table): void {
            $table->string('management_network', 3)->nullable()->after('administrative_status');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('establishment_profiles', function (Blueprint $table): void {
            $table->dropColumn('management_network');
        });
    }
};
