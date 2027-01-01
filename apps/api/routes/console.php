<?php

use App\Console\Commands\ProcessAcademicPeriods;
use App\Services\FinancialDerogationService;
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

Schedule::call(fn () => app(FinancialDerogationService::class)->expireApproved())
    ->dailyAt('06:10')
    ->timezone('Africa/Kinshasa')
    ->name('expire-financial-derogations')
    ->withoutOverlapping();
