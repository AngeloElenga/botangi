<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('academic_periods', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('school_year_id')->constrained()->restrictOnDelete();
            $table->string('label', 64);
            $table->unsignedSmallInteger('position');
            $table->boolean('is_open')->default(true);
            $table->timestamps();
            $table->unique(['school_year_id', 'label'], 'academic_periods_year_label_unique');
            $table->unique(['school_year_id', 'position'], 'academic_periods_year_position_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('academic_periods');
    }
};
