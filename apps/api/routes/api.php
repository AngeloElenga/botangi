<?php

use App\Http\Controllers\Api\V1\Platform\OrganizationController;
use App\Http\Controllers\Api\V1\SessionController;
use App\Http\Middleware\EnsureActiveUser;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Route;

Route::get('/v1/health', function (): JsonResponse {
    return response()->json([
        'data' => [
            'status' => 'ok',
        ],
    ]);
})->name('api.v1.health');

Route::prefix('v1')->name('api.v1.')->group(function (): void {
    Route::post('/auth/login', [SessionController::class, 'store'])
        ->middleware('throttle:login')
        ->name('auth.login');

    Route::post('/auth/forgot-password', [SessionController::class, 'sendPasswordResetLink'])
        ->middleware('throttle:password-reset')
        ->name('auth.forgot-password');

    Route::post('/auth/reset-password', [SessionController::class, 'resetPassword'])
        ->middleware('throttle:password-reset')
        ->name('auth.reset-password');

    Route::middleware(['auth:sanctum', EnsureActiveUser::class])->group(function (): void {
        Route::get('/auth/me', [SessionController::class, 'show'])->name('auth.me');
        Route::post('/auth/logout', [SessionController::class, 'destroy'])->name('auth.logout');

        Route::prefix('platform')
            ->name('platform.')
            ->middleware('permission:platform.organizations.manage')
            ->group(function (): void {
                Route::apiResource('organizations', OrganizationController::class)
                    ->only(['index', 'store']);
            });
    });
});
