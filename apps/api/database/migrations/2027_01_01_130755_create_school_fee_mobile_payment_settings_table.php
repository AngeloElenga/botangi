<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('school_fee_mobile_payment_settings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('establishment_id')->unique('school_mobile_settings_establishment_unique')->constrained()->cascadeOnDelete();
            $table->string('settlement_mode', 40)->default('COLLECTE_BOTANGI');
            $table->string('gateway_driver', 30)->default('fake');
            $table->longText('merchant_credentials')->nullable();
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('school_fee_mobile_payment_settings');
    }
};
