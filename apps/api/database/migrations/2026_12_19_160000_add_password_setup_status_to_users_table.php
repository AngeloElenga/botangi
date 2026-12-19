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
            $table->boolean('requires_password_setup')->default(false);
        });

        DB::table('users')
            ->where('requires_email_verification', false)
            ->whereNull('email_verified_at')
            ->whereIn('email', fn ($query) => $query->select('email')->from('password_reset_tokens'))
            ->update(['requires_password_setup' => true]);
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->dropColumn('requires_password_setup');
        });
    }
};
