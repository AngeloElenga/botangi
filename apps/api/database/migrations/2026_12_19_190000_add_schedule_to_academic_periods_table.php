<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('academic_periods', function (Blueprint $table): void {
            $table->date('start_date')->nullable()->after('position');
            $table->date('end_date')->nullable()->after('start_date');
            $table->timestamp('closed_at')->nullable()->after('is_open');
            $table->string('closure_type', 16)->nullable()->after('closed_at');
            $table->timestamp('closing_notice_sent_at')->nullable()->after('closure_type');
        });
    }

    public function down(): void
    {
        Schema::table('academic_periods', function (Blueprint $table): void {
            $table->dropColumn(['start_date', 'end_date', 'closed_at', 'closure_type', 'closing_notice_sent_at']);
        });
    }
};
