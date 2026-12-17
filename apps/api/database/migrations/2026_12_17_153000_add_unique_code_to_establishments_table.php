<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('establishments', function (Blueprint $table): void {
            $table->string('code', 32)->nullable()->unique();
        });

        DB::table('establishments')
            ->orderBy('id')
            ->get(['id'])
            ->each(function (object $establishment): void {
                DB::table('establishments')
                    ->where('id', $establishment->id)
                    ->update(['code' => 'ETB-'.str_pad((string) $establishment->id, 6, '0', STR_PAD_LEFT)]);
            });
    }

    public function down(): void
    {
        Schema::table('establishments', function (Blueprint $table): void {
            $table->dropUnique(['code']);
            $table->dropColumn('code');
        });
    }
};
