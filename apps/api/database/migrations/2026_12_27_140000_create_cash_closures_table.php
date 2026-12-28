<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('cash_closures', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('establishment_id')->constrained()->restrictOnDelete();
            $table->foreignId('cashbox_id')->constrained()->restrictOnDelete();
            $table->date('closure_date');
            $table->decimal('opening_balance', 18, 2);
            $table->decimal('total_in', 18, 2);
            $table->decimal('total_out', 18, 2);
            $table->decimal('theoretical_balance', 18, 2);
            $table->decimal('counted_balance', 18, 2);
            $table->decimal('difference', 18, 2);
            $table->text('note')->nullable();
            $table->foreignId('closed_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('closed_at');
            $table->timestamps();
            $table->index(['establishment_id', 'cashbox_id', 'closure_date', 'closed_at'], 'cash_closures_establishment_box_date_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('cash_closures');
    }
};
