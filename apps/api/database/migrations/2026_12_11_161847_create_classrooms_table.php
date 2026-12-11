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
        Schema::create('classrooms', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('establishment_id')->constrained()->restrictOnDelete();
            $table->foreignId('school_year_id')->constrained()->restrictOnDelete();
            $table->foreignId('academic_structure_node_id')->constrained('academic_structure_nodes')->restrictOnDelete();
            $table->string('name', 120);
            $table->unsignedInteger('capacity');
            $table->timestamps();
            $table->unique(
                ['school_year_id', 'academic_structure_node_id', 'name'],
                'classrooms_year_node_name_unique',
            );
            $table->index(['establishment_id', 'school_year_id'], 'classrooms_est_year_idx');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('classrooms');
    }
};
