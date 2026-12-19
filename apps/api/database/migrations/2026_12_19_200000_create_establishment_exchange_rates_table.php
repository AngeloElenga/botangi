<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('establishment_exchange_rates', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('establishment_id')->constrained()->restrictOnDelete();
            $table->date('effective_date');
            $table->decimal('cdf_per_usd', 18, 6);
            $table->foreignId('recorded_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->unique(['establishment_id', 'effective_date'], 'establishment_exchange_rate_daily_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('establishment_exchange_rates');
    }
};
