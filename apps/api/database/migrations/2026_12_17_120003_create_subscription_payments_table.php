<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('subscription_payments', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('establishment_subscription_id')->constrained()->restrictOnDelete();
            $table->string('merchant_transaction_id')->unique();
            $table->string('provider_transaction_id')->nullable()->unique();
            $table->string('provider_payment_token')->nullable();
            $table->string('notify_token_hash', 64)->nullable();
            $table->string('status')->default('pending');
            $table->decimal('amount_original', 12, 2);
            $table->char('currency_original', 3);
            $table->decimal('amount_settled', 12, 2);
            $table->char('currency_settled', 3);
            $table->string('billing_interval');
            $table->decimal('exchange_rate', 18, 6)->default(1);
            $table->date('exchange_rate_date')->nullable();
            $table->string('exchange_rate_scope')->default('platform');
            $table->unsignedInteger('provider_amount');
            $table->string('provider_currency', 3);
            $table->text('checkout_url')->nullable();
            $table->json('provider_metadata')->nullable();
            $table->timestamp('paid_at')->nullable();
            $table->timestamps();

            $table->index(['establishment_subscription_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('subscription_payments');
    }
};
