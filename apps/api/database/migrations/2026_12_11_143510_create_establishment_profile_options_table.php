<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('establishment_profile_options')) {
            Schema::create('establishment_profile_options', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('organization_id')->nullable()->constrained()->cascadeOnDelete();
                $table->string('field', 32);
                $table->string('label');
                $table->boolean('is_active')->default(true);
                $table->timestamps();
            });
        }

        if (! Schema::hasIndex('establishment_profile_options', 'profile_options_scope_field_active_idx')) {
            Schema::table('establishment_profile_options', function (Blueprint $table): void {
                $table->index(
                    ['organization_id', 'field', 'is_active'],
                    'profile_options_scope_field_active_idx',
                );
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('establishment_profile_options');
    }
};
