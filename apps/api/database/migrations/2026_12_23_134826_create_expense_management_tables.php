<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('expense_categories', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('establishment_id')->constrained()->restrictOnDelete();
            $table->string('code', 64);
            $table->string('name', 120);
            $table->decimal('monthly_budget_usd', 18, 2)->default(0);
            $table->decimal('monthly_budget_cdf', 18, 2)->default(0);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->unique(['establishment_id', 'code'], 'expense_categories_establishment_code_unique');
            $table->index(['establishment_id', 'is_active', 'name'], 'expense_categories_establishment_active_idx');
        });

        Schema::create('expenses', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('establishment_id')->constrained()->restrictOnDelete();
            $table->foreignId('expense_category_id')->constrained()->restrictOnDelete();
            $table->string('reference', 64);
            $table->string('description', 255);
            $table->string('beneficiary', 180);
            $table->decimal('amount', 18, 2);
            $table->string('currency', 3);
            $table->date('expense_date');
            $table->string('status', 24)->default('brouillon');
            $table->decimal('paid_amount', 18, 2)->default(0);
            $table->string('attachment_path')->nullable();
            $table->string('attachment_name')->nullable();
            $table->foreignId('created_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('submitted_at')->nullable();
            $table->timestamp('approved_at')->nullable();
            $table->foreignId('approved_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->unique(['establishment_id', 'reference'], 'expenses_establishment_reference_unique');
            $table->index(['establishment_id', 'expense_date', 'status'], 'expenses_establishment_date_status_idx');
            $table->index(['establishment_id', 'expense_category_id', 'expense_date'], 'expenses_establishment_category_date_idx');
        });

        Schema::create('expense_payments', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('expense_id')->constrained()->restrictOnDelete();
            $table->foreignId('cashbox_id')->constrained()->restrictOnDelete();
            $table->decimal('amount_received', 18, 2);
            $table->string('currency_received', 3);
            $table->decimal('amount_applied', 18, 2);
            $table->string('currency_applied', 3);
            $table->decimal('exchange_rate', 18, 6)->nullable();
            $table->date('exchange_rate_date')->nullable();
            $table->string('exchange_rate_scope', 32)->nullable();
            $table->uuid('idempotency_key')->unique('expense_payments_idempotency_unique');
            $table->char('request_fingerprint', 64);
            $table->foreignId('recorded_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('paid_at');
            $table->timestamps();
            $table->index(['expense_id', 'paid_at'], 'expense_payments_expense_paid_at_idx');
        });

        Schema::table('cash_movements', function (Blueprint $table): void {
            $table->foreignId('expense_payment_id')
                ->nullable()
                ->unique('cash_movements_expense_payment_unique')
                ->after('student_fee_payment_id')
                ->constrained()
                ->restrictOnDelete();
        });

        Schema::create('expense_events', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('expense_id')->constrained()->restrictOnDelete();
            $table->foreignId('recorded_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('action', 160);
            $table->text('note')->nullable();
            $table->timestamp('created_at');
            $table->index(['expense_id', 'created_at'], 'expense_events_expense_created_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('expense_events');

        Schema::table('cash_movements', function (Blueprint $table): void {
            $table->dropForeign(['expense_payment_id']);
            $table->dropUnique('cash_movements_expense_payment_unique');
            $table->dropColumn('expense_payment_id');
        });

        Schema::dropIfExists('expense_payments');
        Schema::dropIfExists('expenses');
        Schema::dropIfExists('expense_categories');
    }
};
