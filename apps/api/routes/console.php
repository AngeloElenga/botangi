<?php

use App\Console\Commands\ProcessAcademicPeriods;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Schedule::call(fn () => app(ProcessAcademicPeriods::class)->handle())
    ->dailyAt('06:00')
    ->timezone('Africa/Kinshasa')
    ->name('process-academic-periods')
    ->withoutOverlapping();
