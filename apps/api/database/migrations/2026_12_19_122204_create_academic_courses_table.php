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
        Schema::create('academic_courses', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('academic_structure_node_id')->constrained()->restrictOnDelete();
            $table->string('code', 32);
            $table->string('label', 160);
            $table->string('activity_type', 64)->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->unique(['academic_structure_node_id', 'code'], 'academic_courses_node_code_unique');
            $table->index(['academic_structure_node_id', 'is_active'], 'academic_courses_node_active_idx');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('academic_courses');
    }
};
