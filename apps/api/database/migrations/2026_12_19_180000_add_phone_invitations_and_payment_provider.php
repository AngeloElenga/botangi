<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->string('email')->nullable()->change();
            $table->string('phone', 18)->nullable()->unique();
            $table->timestamp('phone_verified_at')->nullable();
        });

        Schema::table('subscription_payments', function (Blueprint $table): void {
            $table->string('provider', 32)->default('cinetpay')->after('establishment_subscription_id');
        });

        Schema::create('phone_invitation_codes', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained()->cascadeOnDelete();
            $table->string('phone', 18);
            $table->string('code_hash', 64);
            $table->unsignedTinyInteger('attempts')->default(0);
            $table->timestamp('expires_at')->index();
        });
    }

    public function down(): void
    {
        if (DB::table('users')->whereNull('email')->exists()) {
            throw new RuntimeException('Impossible de revenir en arrière : des utilisateurs sans e-mail existent. Ajoutez-leur une adresse avant le rollback.');
        }

        Schema::dropIfExists('phone_invitation_codes');

        Schema::table('subscription_payments', function (Blueprint $table): void {
            $table->dropColumn('provider');
        });

        Schema::table('users', function (Blueprint $table): void {
            $table->dropUnique(['phone']);
            $table->dropColumn(['phone', 'phone_verified_at']);
            $table->string('email')->nullable(false)->change();
        });
    }
};
