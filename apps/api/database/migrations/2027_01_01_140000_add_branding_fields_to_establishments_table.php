<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('establishments', function (Blueprint $table): void {
            $table->string('logo_path')->nullable();
            $table->string('motto')->nullable();
            $table->string('education_authority')->nullable();
            $table->string('approval_number', 100)->nullable();
            $table->string('secope_number', 100)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('establishments', function (Blueprint $table): void {
            $table->dropColumn(['logo_path', 'motto', 'education_authority', 'approval_number', 'secope_number']);
        });
    }
};
