<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        if (! Schema::hasTable('fee_categories')) {
            Schema::create('fee_categories', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('establishment_id')->constrained()->restrictOnDelete();
                $table->foreignId('school_year_id')->constrained()->restrictOnDelete();
                $table->string('name', 120);
                $table->string('code', 64);
                $table->string('reference_currency', 3)->default('USD');
                $table->boolean('is_required')->default(false);
                $table->unsignedSmallInteger('display_order')->default(0);
                $table->boolean('is_active')->default(true);
                $table->timestamps();
                $table->unique(['school_year_id', 'code'], 'fee_categories_year_code_unique');
                $table->index(['establishment_id', 'school_year_id', 'is_active'], 'fee_categories_establishment_year_idx');
            });
        }

        if (! Schema::hasTable('fee_installments')) {
            Schema::create('fee_installments', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('school_fee_id')->constrained()->restrictOnDelete();
                $table->foreignId('academic_period_id')->nullable()->constrained('academic_periods')->nullOnDelete();
                $table->string('label', 120);
                $table->unsignedSmallInteger('position');
                $table->decimal('amount', 18, 2);
                $table->date('due_date')->nullable();
                $table->timestamps();
                $table->unique(['school_fee_id', 'position'], 'fee_installments_fee_position_unique');
                $table->index(['academic_period_id', 'due_date'], 'fee_installments_period_due_idx');
            });
        }

        if (! Schema::hasTable('school_fee_targets')) {
            Schema::create('school_fee_targets', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('school_fee_id')->constrained()->restrictOnDelete();
                $table->string('target_type', 16);
                $table->unsignedBigInteger('target_id')->nullable();
                $table->timestamps();
                $table->unique(['school_fee_id', 'target_type', 'target_id'], 'school_fee_targets_scope_unique');
                $table->index(['target_type', 'target_id'], 'school_fee_targets_target_idx');
            });
        }

        Schema::table('school_fees', function (Blueprint $table): void {
            if (! Schema::hasColumn('school_fees', 'fee_category_id')) {
                $table->foreignId('fee_category_id')->nullable()->after('school_year_id')->constrained('fee_categories')->nullOnDelete();
            }
            if (! Schema::hasColumn('school_fees', 'frequency')) {
                $table->string('frequency', 24)->default('annuel')->after('currency');
            }
            if (! Schema::hasColumn('school_fees', 'period_key')) {
                $table->string('period_key', 8)->nullable()->after('frequency');
            }
        });

        Schema::table('student_fee_charges', function (Blueprint $table): void {
            if (! Schema::hasColumn('student_fee_charges', 'fee_installment_id')) {
                $table->foreignId('fee_installment_id')->nullable()->after('school_fee_id')->constrained('fee_installments')->nullOnDelete();
            }
        });

        $fees = DB::table('school_fees')->orderBy('id')->get();
        $categoryIds = [];

        foreach ($fees as $fee) {
            $categoryName = trim((string) $fee->category_label);
            $categoryKey = $fee->establishment_id.'|'.$fee->school_year_id.'|'.mb_strtolower($categoryName);
            if (! isset($categoryIds[$categoryKey])) {
                $existingCategory = DB::table('fee_categories')
                    ->where('establishment_id', $fee->establishment_id)
                    ->where('school_year_id', $fee->school_year_id)
                    ->where('name', $categoryName)
                    ->first();

                if ($existingCategory !== null) {
                    $categoryIds[$categoryKey] = (int) $existingCategory->id;
                } else {
                    $baseCode = Str::slug($categoryName, '_');
                    $baseCode = $baseCode === '' ? 'categorie' : mb_substr($baseCode, 0, 56);
                    $code = $baseCode;
                    $suffix = 2;

                    while (DB::table('fee_categories')
                        ->where('school_year_id', $fee->school_year_id)
                        ->where('code', $code)
                        ->exists()) {
                        $code = mb_substr($baseCode, 0, 58).'-'.$suffix;
                        $suffix++;
                    }

                    $now = now();
                    $categoryIds[$categoryKey] = DB::table('fee_categories')->insertGetId([
                        'establishment_id' => $fee->establishment_id,
                        'school_year_id' => $fee->school_year_id,
                        'name' => $categoryName,
                        'code' => $code,
                        'reference_currency' => $fee->currency,
                        'is_required' => false,
                        'display_order' => 0,
                        'is_active' => true,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]);
                }
            }

            if ($fee->fee_category_id === null) {
                DB::table('school_fees')->where('id', $fee->id)->update([
                    'fee_category_id' => $categoryIds[$categoryKey],
                    'frequency' => 'annuel',
                ]);
            }

            $now = now();
            $installmentId = DB::table('fee_installments')
                ->where('school_fee_id', $fee->id)
                ->where('position', 1)
                ->value('id');
            if ($installmentId === null) {
                $installmentId = DB::table('fee_installments')->insertGetId([
                    'school_fee_id' => $fee->id,
                    'academic_period_id' => null,
                    'label' => $fee->period_label,
                    'position' => 1,
                    'amount' => $fee->amount,
                    'due_date' => null,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }

            DB::table('student_fee_charges')
                ->where('school_fee_id', $fee->id)
                ->whereNull('fee_installment_id')
                ->update(['fee_installment_id' => $installmentId]);

            $hasAllTarget = DB::table('school_fee_targets')
                ->where('school_fee_id', $fee->id)
                ->where('target_type', 'all')
                ->whereNull('target_id')
                ->exists();
            if (! $hasAllTarget) {
                DB::table('school_fee_targets')->insert([
                    'school_fee_id' => $fee->id,
                    'target_type' => 'all',
                    'target_id' => null,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }
        }

        // MySQL may currently be using the old composite unique index to support
        // the school_fee_id foreign key. Add a standalone index before removing it.
        if (! Schema::hasIndex('student_fee_charges', 'student_fee_charge_school_fee_idx')) {
            Schema::table('student_fee_charges', function (Blueprint $table): void {
                $table->index('school_fee_id', 'student_fee_charge_school_fee_idx');
            });
        }

        if (Schema::hasIndex('student_fee_charges', 'student_fee_charge_fee_student_unique')) {
            Schema::table('student_fee_charges', function (Blueprint $table): void {
                $table->dropUnique('student_fee_charge_fee_student_unique');
            });
        }

        if (! Schema::hasIndex('student_fee_charges', 'student_fee_charge_installment_student_unique')) {
            Schema::table('student_fee_charges', function (Blueprint $table): void {
                $table->unique(['fee_installment_id', 'student_id'], 'student_fee_charge_installment_student_unique');
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (Schema::hasIndex('student_fee_charges', 'student_fee_charge_installment_student_unique')) {
            Schema::table('student_fee_charges', function (Blueprint $table): void {
                $table->dropUnique('student_fee_charge_installment_student_unique');
            });
        }

        if (Schema::hasColumn('student_fee_charges', 'fee_installment_id')) {
            Schema::table('student_fee_charges', function (Blueprint $table): void {
                $table->dropConstrainedForeignId('fee_installment_id');
            });
        }

        if (! Schema::hasIndex('student_fee_charges', 'student_fee_charge_fee_student_unique')) {
            Schema::table('student_fee_charges', function (Blueprint $table): void {
                $table->unique(['school_fee_id', 'student_id'], 'student_fee_charge_fee_student_unique');
            });
        }

        if (Schema::hasIndex('student_fee_charges', 'student_fee_charge_school_fee_idx')) {
            Schema::table('student_fee_charges', function (Blueprint $table): void {
                $table->dropIndex('student_fee_charge_school_fee_idx');
            });
        }

        Schema::table('school_fees', function (Blueprint $table): void {
            if (Schema::hasColumn('school_fees', 'fee_category_id')) {
                $table->dropConstrainedForeignId('fee_category_id');
            }
            $columns = array_values(array_filter(
                ['frequency', 'period_key'],
                fn (string $column): bool => Schema::hasColumn('school_fees', $column),
            ));
            if ($columns !== []) {
                $table->dropColumn($columns);
            }
        });

        if (Schema::hasTable('school_fee_targets')) {
            Schema::drop('school_fee_targets');
        }
        if (Schema::hasTable('fee_installments')) {
            Schema::drop('fee_installments');
        }
        if (Schema::hasTable('fee_categories')) {
            Schema::drop('fee_categories');
        }
    }
};
