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
        Schema::create('staff_functions', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('establishment_id')->constrained()->restrictOnDelete();
            $table->string('label', 120);
            $table->string('category', 32);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->unique(['establishment_id', 'label'], 'staff_functions_establishment_label_unique');
        });

        Schema::create('staff_members', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('establishment_id')->constrained()->restrictOnDelete();
            $table->foreignId('staff_function_id')->constrained()->restrictOnDelete();
            $table->string('matricule', 64);
            $table->uuid('registration_key')->nullable();
            $table->char('registration_fingerprint', 64)->nullable();
            $table->string('last_name', 120);
            $table->string('first_name', 120);
            $table->string('gender', 1);
            $table->string('phone', 32);
            $table->string('email')->nullable();
            $table->string('status', 32)->default('actif');
            $table->time('scheduled_start');
            $table->time('scheduled_end');
            $table->date('hired_at');
            $table->timestamps();
            $table->unique(['establishment_id', 'matricule'], 'staff_members_establishment_matricule_unique');
            $table->unique(['establishment_id', 'registration_key'], 'staff_members_establishment_registration_key_unique');
            $table->index(['establishment_id', 'last_name', 'first_name'], 'staff_members_establishment_name_idx');
        });

        Schema::create('staff_matricule_counters', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('establishment_id')->constrained()->restrictOnDelete();
            $table->unsignedInteger('last_number')->default(0);
            $table->timestamps();
            $table->unique('establishment_id', 'staff_matricule_counters_establishment_unique');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('staff_matricule_counters');
        Schema::dropIfExists('staff_members');
        Schema::dropIfExists('staff_functions');
    }
};
