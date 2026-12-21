<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('classrooms', function (Blueprint $table) {
            $table->string('division', 16)->nullable()->after('name');
            $table->foreignId('class_teacher_id')->nullable()->after('division')->constrained('staff_members')->nullOnDelete();
        });

        DB::table('classrooms')->select(['id', 'name'])->orderBy('id')->chunkById(200, function ($classrooms): void {
            foreach ($classrooms as $classroom) {
                if (preg_match('/(?:^|\s)([A-Z])$/iu', trim($classroom->name), $matches) === 1) {
                    DB::table('classrooms')->where('id', $classroom->id)->update(['division' => mb_strtoupper($matches[1])]);
                }
            }
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('classrooms', function (Blueprint $table) {
            $table->dropConstrainedForeignId('class_teacher_id');
            $table->dropColumn('division');
        });
    }
};
