<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('platform_exchange_rates', function (Blueprint $table): void {
            $table->id();
            $table->date('effective_date')->unique();
            $table->decimal('cdf_per_usd', 18, 6);
            $table->foreignId('recorded_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('platform_exchange_rates');
    }
};
