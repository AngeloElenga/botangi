<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('school_fees', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('establishment_id')->constrained()->restrictOnDelete();
            $table->foreignId('school_year_id')->constrained()->restrictOnDelete();
            $table->string('category_label', 120);
            $table->string('label', 160);
            $table->decimal('amount', 18, 2);
            $table->string('currency', 3);
            $table->string('period_label', 100);
            $table->uuid('idempotency_key');
            $table->string('request_fingerprint', 64);
            $table->foreignId('created_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->unique(['establishment_id', 'idempotency_key'], 'school_fees_idempotency_unique');
            $table->index(['establishment_id', 'school_year_id'], 'school_fees_establishment_year_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('school_fees');
    }
};
