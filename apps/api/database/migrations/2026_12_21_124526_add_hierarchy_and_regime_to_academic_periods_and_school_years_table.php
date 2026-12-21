<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('academic_periods', function (Blueprint $table): void {
            $table->foreignId('parent_id')->nullable()->after('school_year_id')->constrained('academic_periods')->nullOnDelete();
            $table->string('type', 16)->default('PERIODE')->after('label');
            $table->boolean('is_active')->default(true)->after('type');
            $table->index(['school_year_id', 'parent_id', 'position'], 'academic_periods_tree_position_idx');
        });

        Schema::table('school_years', function (Blueprint $table): void {
            $table->string('academic_regime', 16)->default('semestriel')->after('is_current');
        });

        DB::table('academic_periods')->orderBy('id')->each(function (object $period): void {
            $label = mb_strtolower((string) $period->label);
            $type = str_contains($label, 'semestre')
                ? 'SEMESTRE'
                : (str_contains($label, 'trimestre')
                    ? 'TRIMESTRE'
                    : (str_contains($label, 'examen') ? 'EXAMEN' : 'PERIODE'));
            DB::table('academic_periods')->where('id', $period->id)->update(['type' => $type]);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('school_years', function (Blueprint $table): void {
            $table->dropColumn('academic_regime');
        });

        Schema::table('academic_periods', function (Blueprint $table): void {
            $table->dropIndex('academic_periods_tree_position_idx');
            $table->dropConstrainedForeignId('parent_id');
            $table->dropColumn(['type', 'is_active']);
        });
    }
};
