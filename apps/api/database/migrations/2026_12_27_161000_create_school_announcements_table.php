<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('school_announcements', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('establishment_id')->constrained()->restrictOnDelete();
            $table->foreignId('author_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('title', 160);
            $table->text('body');
            $table->string('audience', 32);
            $table->json('channels');
            $table->timestamp('published_at');
            $table->timestamps();
            $table->index(['establishment_id', 'audience', 'published_at'], 'school_announcements_audience_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('school_announcements');
    }
};
