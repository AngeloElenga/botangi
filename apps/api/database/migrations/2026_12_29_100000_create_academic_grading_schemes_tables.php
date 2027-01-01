<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('academic_grading_schemes')) {
            Schema::create('academic_grading_schemes', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('establishment_id')->constrained()->restrictOnDelete();
                $table->foreignId('school_year_id')->constrained()->restrictOnDelete();
                $table->unsignedInteger('version');
                $table->decimal('scale_maximum', 8, 2);
                $table->decimal('pass_mark', 8, 2)->nullable();
                $table->string('source_reference', 255);
                $table->boolean('is_active')->default(true);
                $table->foreignId('created_by_user_id')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamps();
                $table->unique(['school_year_id', 'version'], 'academic_grading_schemes_year_version_unique');
                $table->index(['establishment_id', 'school_year_id', 'is_active'], 'academic_grading_schemes_scope_idx');
            });
        }

        if (! Schema::hasTable('academic_grading_period_coefficients')) {
            Schema::create('academic_grading_period_coefficients', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('academic_grading_scheme_id');
                $table->foreignId('academic_period_id');
                $table->decimal('coefficient', 6, 2);
                $table->timestamps();
                $table->unique(['academic_grading_scheme_id', 'academic_period_id'], 'academic_grading_period_coefficient_unique');
            });
        }

        $this->ajouterCleEtrangereSiAbsente(
            'academic_grading_period_coefficients',
            'academic_grading_scheme_id',
            'academic_grading_schemes',
            'agpc_scheme_fk',
        );
        $this->ajouterCleEtrangereSiAbsente(
            'academic_grading_period_coefficients',
            'academic_period_id',
            'academic_periods',
            'agpc_period_fk',
        );
    }

    public function down(): void
    {
        Schema::dropIfExists('academic_grading_period_coefficients');
        Schema::dropIfExists('academic_grading_schemes');
    }

    private function ajouterCleEtrangereSiAbsente(string $tableName, string $columnName, string $referencedTable, string $constraintName): void
    {
        $exists = collect(Schema::getForeignKeys($tableName))->contains(
            fn (array $foreignKey): bool => $foreignKey['columns'] === [$columnName]
                && $foreignKey['foreign_table'] === $referencedTable
                && $foreignKey['foreign_columns'] === ['id'],
        );

        if ($exists) {
            return;
        }

        Schema::table($tableName, function (Blueprint $table) use ($columnName, $referencedTable, $constraintName): void {
            $table->foreign($columnName, $constraintName)
                ->references('id')
                ->on($referencedTable)
                ->restrictOnDelete();
        });
    }
};
