<?php

use App\Http\Controllers\Api\V1\DashboardController;
use App\Http\Controllers\Api\V1\DocumentVerificationController;
use App\Http\Controllers\Api\V1\EstablishmentAcademicCourseController;
use App\Http\Controllers\Api\V1\EstablishmentAcademicEvaluationController;
use App\Http\Controllers\Api\V1\EstablishmentAcademicGradingSchemeController;
use App\Http\Controllers\Api\V1\EstablishmentAcademicPeriodController;
use App\Http\Controllers\Api\V1\EstablishmentAnnouncementController;
use App\Http\Controllers\Api\V1\EstablishmentAttendanceController;
use App\Http\Controllers\Api\V1\EstablishmentCashController;
use App\Http\Controllers\Api\V1\EstablishmentDerogationController;
use App\Http\Controllers\Api\V1\EstablishmentDetailsController;
use App\Http\Controllers\Api\V1\EstablishmentExchangeRateController;
use App\Http\Controllers\Api\V1\EstablishmentExpenseController;
use App\Http\Controllers\Api\V1\EstablishmentImportController;
use App\Http\Controllers\Api\V1\EstablishmentReportCardPreviewController;
use App\Http\Controllers\Api\V1\EstablishmentSchoolFeeController;
use App\Http\Controllers\Api\V1\EstablishmentSchoolFeeMobileSettingsController;
use App\Http\Controllers\Api\V1\EstablishmentStaffController;
use App\Http\Controllers\Api\V1\EstablishmentStudentController;
use App\Http\Controllers\Api\V1\EstablishmentTeacherAssignmentController;
use App\Http\Controllers\Api\V1\EstablishmentUserController;
use App\Http\Controllers\Api\V1\GeoController;
use App\Http\Controllers\Api\V1\GuardianDerogationController;
use App\Http\Controllers\Api\V1\GuardianPortalController;
use App\Http\Controllers\Api\V1\GuardianSchoolFeePaymentController;
use App\Http\Controllers\Api\V1\NotificationController;
use App\Http\Controllers\Api\V1\OrganizationEstablishmentController;
use App\Http\Controllers\Api\V1\OrganizationSubscriptionController;
use App\Http\Controllers\Api\V1\OrganizationUserController;
use App\Http\Controllers\Api\V1\Platform\AcademicStructureController;
use App\Http\Controllers\Api\V1\Platform\ClassroomController;
use App\Http\Controllers\Api\V1\Platform\EstablishmentController;
use App\Http\Controllers\Api\V1\Platform\EstablishmentProfileController;
use App\Http\Controllers\Api\V1\Platform\EstablishmentProfileOptionController;
use App\Http\Controllers\Api\V1\Platform\OrganizationController;
use App\Http\Controllers\Api\V1\Platform\PlatformDashboardController;
use App\Http\Controllers\Api\V1\Platform\PlatformExchangeRateController;
use App\Http\Controllers\Api\V1\Platform\PlatformUserController;
use App\Http\Controllers\Api\V1\Platform\SchoolYearController;
use App\Http\Controllers\Api\V1\Platform\SubscriptionPlanController;
use App\Http\Controllers\Api\V1\RegistrationController;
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
    Route::get('/geo/provinces', [GeoController::class, 'provinces'])->name('geo.provinces');
    Route::get('/geo/cities', [GeoController::class, 'cities'])->name('geo.cities');
    Route::get('/geo/communes', [GeoController::class, 'communes'])->name('geo.communes');
    Route::get('/geo/communes/{commune}/quartiers', [GeoController::class, 'quartiers'])
        ->whereNumber('commune')
        ->name('geo.quartiers');

    Route::get('/subscription-plans', [RegistrationController::class, 'plans'])
        ->name('subscription-plans.index');

    Route::post('/register', [RegistrationController::class, 'store'])
        ->middleware('throttle:registration')
        ->name('register');

    Route::post('/webhooks/cinetpay', [OrganizationSubscriptionController::class, 'webhook'])
        ->name('webhooks.cinetpay');

    Route::get('/derogations/{derogation}/verify', [EstablishmentDerogationController::class, 'verify'])
        ->whereNumber('derogation')
        ->middleware('signed:relative')
        ->name('derogations.verify');
    Route::get('/documents/verify/{type}/{document}', DocumentVerificationController::class)
        ->where('type', 'receipt|derogation|expense_payment')
        ->whereNumber('document')
        ->middleware(['signed:relative', 'throttle:30,1'])
        ->name('documents.verify');
    Route::get('/documents/check/{token}', [DocumentVerificationController::class, 'byToken'])
        ->where('token', '[A-Za-z0-9._-]+')
        ->middleware('throttle:30,1')
        ->name('documents.check');

    Route::post('/auth/login', [SessionController::class, 'store'])
        ->middleware('throttle:login')
        ->name('auth.login');

    Route::post('/auth/forgot-password', [SessionController::class, 'sendPasswordResetLink'])
        ->middleware('throttle:password-reset')
        ->name('auth.forgot-password');

    Route::post('/auth/reset-password', [SessionController::class, 'resetPassword'])
        ->middleware('throttle:password-reset')
        ->name('auth.reset-password');

    Route::post('/auth/accept-invitation', [SessionController::class, 'acceptInvitation'])
        ->middleware('throttle:5,1')
        ->name('auth.invitation.accept');

    Route::middleware(['auth:sanctum', EnsureActiveUser::class])->group(function (): void {
        Route::get('/auth/me', [SessionController::class, 'show'])->name('auth.me');
        Route::post('/auth/logout', [SessionController::class, 'destroy'])->name('auth.logout');
        Route::get('/notifications', [NotificationController::class, 'index'])->name('notifications.index');
        Route::post('/notifications/read-all', [NotificationController::class, 'markAllRead'])->name('notifications.read-all');
        Route::get('/guardian/children', [GuardianPortalController::class, 'index'])
            ->name('guardian.children.index');
        Route::get('/guardian/children/{student}', [GuardianPortalController::class, 'show'])
            ->whereNumber('student')
            ->name('guardian.children.show');
        Route::get('/guardian/derogations', [GuardianDerogationController::class, 'index'])
            ->name('guardian.derogations.index');
        Route::post('/guardian/children/{student}/derogations', [GuardianDerogationController::class, 'store'])
            ->whereNumber('student')
            ->middleware('throttle:10,1')
            ->name('guardian.children.derogations.store');
        Route::get('/guardian/derogations/{derogation}/ticket', [GuardianDerogationController::class, 'ticket'])
            ->whereNumber('derogation')
            ->name('guardian.derogations.ticket');
        Route::get('/guardian/derogations/{derogation}/attachment', [GuardianDerogationController::class, 'attachment'])
            ->whereNumber('derogation')
            ->name('guardian.derogations.attachment');
        Route::post('/guardian/children/{student}/mobile-payments', [GuardianSchoolFeePaymentController::class, 'initiate'])
            ->whereNumber('student')
            ->middleware('throttle:10,1')
            ->name('guardian.children.mobile-payments.store');
        Route::get('/guardian/mobile-payments/{transaction}', [GuardianSchoolFeePaymentController::class, 'show'])
            ->whereNumber('transaction')
            ->name('guardian.mobile-payments.show');
        Route::post('/guardian/mobile-payments/{transaction}/simulate', [GuardianSchoolFeePaymentController::class, 'simulate'])
            ->whereNumber('transaction')
            ->middleware('throttle:10,1')
            ->name('guardian.mobile-payments.simulate');
        Route::get('/guardian/mobile-payments/{transaction}/receipt', [GuardianSchoolFeePaymentController::class, 'receipt'])
            ->whereNumber('transaction')
            ->name('guardian.mobile-payments.receipt');
        Route::get('/guardian/announcements', [GuardianPortalController::class, 'announcements'])
            ->name('guardian.announcements.index');
        Route::post('/guardian/announcements/{announcement}/read', [GuardianPortalController::class, 'markAnnouncementRead'])
            ->whereNumber('announcement')
            ->name('guardian.announcements.read');

        Route::patch('/establishments/{establishment}', [EstablishmentDetailsController::class, 'update'])
            ->whereNumber('establishment')
            ->middleware('permission:settings.manage')
            ->name('establishments.details.update');
        Route::get('/establishments/{establishment}/director-candidates', [EstablishmentDetailsController::class, 'directorCandidates'])
            ->whereNumber('establishment')
            ->middleware('permission:settings.manage')
            ->name('establishments.director-candidates');
        Route::post('/establishments/{establishment}/logo', [EstablishmentDetailsController::class, 'uploadLogo'])
            ->whereNumber('establishment')
            ->middleware('permission:settings.manage')
            ->name('establishments.logo.upload');
        Route::delete('/establishments/{establishment}/logo', [EstablishmentDetailsController::class, 'deleteLogo'])
            ->whereNumber('establishment')
            ->middleware('permission:settings.manage')
            ->name('establishments.logo.delete');
        Route::post('/establishments/{establishment}/official-seal', [EstablishmentDetailsController::class, 'uploadSeal'])
            ->whereNumber('establishment')
            ->middleware('permission:settings.manage')
            ->name('establishments.official-seal.upload');
        Route::delete('/establishments/{establishment}/official-seal', [EstablishmentDetailsController::class, 'deleteSeal'])
            ->whereNumber('establishment')
            ->middleware('permission:settings.manage')
            ->name('establishments.official-seal.delete');

        Route::prefix('establishments/{establishment}')
            ->name('establishments.')
            ->group(function (): void {
                Route::get('/announcements/targets', [EstablishmentAnnouncementController::class, 'targets'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:communication.view'])
                    ->name('announcements.targets');

                Route::get('/announcements', [EstablishmentAnnouncementController::class, 'index'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:communication.view'])
                    ->name('announcements.index');

                Route::post('/announcements', [EstablishmentAnnouncementController::class, 'store'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:communication.send'])
                    ->name('announcements.store');

                Route::get('/cashboxes', [EstablishmentCashController::class, 'index'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:cash.view'])
                    ->name('cashboxes.index');

                Route::post('/cashboxes', [EstablishmentCashController::class, 'store'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:cash.manage'])
                    ->name('cashboxes.store');

                Route::get('/cash-movements', [EstablishmentCashController::class, 'movements'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:cash.view'])
                    ->name('cash-movements.index');

                Route::get('/cash-closures', [EstablishmentCashController::class, 'closures'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:cash.view'])
                    ->name('cash-closures.index');

                Route::post('/cashboxes/{cashbox}/open', [EstablishmentCashController::class, 'open'])
                    ->whereNumber('establishment')
                    ->whereNumber('cashbox')
                    ->middleware(['subscription.active', 'permission:cash.manage'])
                    ->name('cashboxes.open');

                Route::post('/cashboxes/{cashbox}/close', [EstablishmentCashController::class, 'close'])
                    ->whereNumber('establishment')
                    ->whereNumber('cashbox')
                    ->middleware(['subscription.active', 'permission:cash.manage'])
                    ->name('cashboxes.close');

                Route::get('/expense-categories', [EstablishmentExpenseController::class, 'categories'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:expenses.view'])
                    ->name('expense-categories.index');

                Route::post('/expense-categories', [EstablishmentExpenseController::class, 'storeCategory'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:expenses.create'])
                    ->name('expense-categories.store');

                Route::patch('/expense-categories/{category}', [EstablishmentExpenseController::class, 'updateCategory'])
                    ->whereNumber('establishment')
                    ->whereNumber('category')
                    ->middleware(['subscription.active', 'permission:settings.manage'])
                    ->name('expense-categories.update');

                Route::delete('/expense-categories/{category}', [EstablishmentExpenseController::class, 'deleteCategory'])
                    ->whereNumber('establishment')
                    ->whereNumber('category')
                    ->middleware(['subscription.active', 'permission:settings.manage'])
                    ->name('expense-categories.destroy');

                Route::get('/expenses', [EstablishmentExpenseController::class, 'index'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:expenses.view'])
                    ->name('expenses.index');

                Route::post('/expenses', [EstablishmentExpenseController::class, 'store'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:expenses.create'])
                    ->name('expenses.store');

                Route::patch('/expenses/{expense}', [EstablishmentExpenseController::class, 'update'])
                    ->whereNumber('establishment')
                    ->whereNumber('expense')
                    ->middleware(['subscription.active', 'permission:expenses.create'])
                    ->name('expenses.update');

                Route::post('/expenses/{expense}/submit', [EstablishmentExpenseController::class, 'submit'])
                    ->whereNumber('establishment')
                    ->whereNumber('expense')
                    ->middleware(['subscription.active', 'permission:expenses.create'])
                    ->name('expenses.submit');

                Route::post('/expenses/{expense}/approve', [EstablishmentExpenseController::class, 'approve'])
                    ->whereNumber('establishment')
                    ->whereNumber('expense')
                    ->middleware(['subscription.active', 'permission:expenses.approve'])
                    ->name('expenses.approve');

                Route::post('/expenses/{expense}/reject', [EstablishmentExpenseController::class, 'reject'])
                    ->whereNumber('establishment')
                    ->whereNumber('expense')
                    ->middleware(['subscription.active', 'permission:expenses.approve'])
                    ->name('expenses.reject');

                Route::post('/expenses/{expense}/cancel', [EstablishmentExpenseController::class, 'cancel'])
                    ->whereNumber('establishment')
                    ->whereNumber('expense')
                    ->middleware(['subscription.active', 'permission:expenses.approve'])
                    ->name('expenses.cancel');

                Route::post('/expenses/{expense}/pay', [EstablishmentExpenseController::class, 'pay'])
                    ->whereNumber('establishment')
                    ->whereNumber('expense')
                    ->middleware(['subscription.active', 'permission:expenses.pay'])
                    ->name('expenses.pay');

                Route::get('/expenses/{expense}/attachment', [EstablishmentExpenseController::class, 'attachment'])
                    ->whereNumber('establishment')
                    ->whereNumber('expense')
                    ->middleware(['subscription.active', 'permission:expenses.view'])
                    ->name('expenses.attachment');

                Route::get('/expenses/{expense}/payments/{payment}/voucher', [EstablishmentExpenseController::class, 'voucher'])
                    ->whereNumber('establishment')
                    ->whereNumber('expense')
                    ->whereNumber('payment')
                    ->middleware(['subscription.active', 'permission:expenses.view'])
                    ->name('expenses.payments.voucher');

                Route::get('/exchange-rates', [EstablishmentExchangeRateController::class, 'index'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:finance.view'])
                    ->name('exchange-rates.index');

                Route::post('/exchange-rates', [EstablishmentExchangeRateController::class, 'store'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:finance.manage'])
                    ->name('exchange-rates.store');

                Route::get('/fee-categories', [EstablishmentSchoolFeeController::class, 'categories'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:finance.view'])
                    ->name('fee-categories.index');

                Route::post('/fee-categories', [EstablishmentSchoolFeeController::class, 'storeCategory'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:finance.manage'])
                    ->name('fee-categories.store');

                Route::get('/fees', [EstablishmentSchoolFeeController::class, 'index'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:finance.view'])
                    ->name('fees.index');

                Route::post('/fees', [EstablishmentSchoolFeeController::class, 'store'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:finance.manage'])
                    ->name('fees.store');

                Route::get('/balances', [EstablishmentSchoolFeeController::class, 'balances'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:finance.view'])
                    ->name('balances.index');

                Route::get('/students/{student}/charges', [EstablishmentSchoolFeeController::class, 'studentCharges'])
                    ->whereNumber('establishment')
                    ->whereNumber('student')
                    ->middleware(['subscription.active', 'permission:finance.view'])
                    ->name('student-charges.index');

                Route::post('/charges/{charge}/discounts', [EstablishmentSchoolFeeController::class, 'storeDiscount'])
                    ->whereNumber('establishment')
                    ->whereNumber('charge')
                    ->middleware(['subscription.active', 'permission:finance.manage'])
                    ->name('charges.discounts.store');

                Route::post('/charges/{charge}/remove', [EstablishmentSchoolFeeController::class, 'removeCharge'])
                    ->whereNumber('establishment')
                    ->whereNumber('charge')
                    ->middleware(['subscription.active', 'permission:finance.manage'])
                    ->name('charges.remove');

                Route::post('/charges/{charge}/discounts/{adjustment}/reverse', [EstablishmentSchoolFeeController::class, 'reverseDiscount'])
                    ->whereNumber('establishment')
                    ->whereNumber('charge')
                    ->whereNumber('adjustment')
                    ->middleware(['subscription.active', 'permission:finance.manage'])
                    ->name('charges.discounts.reverse');

                Route::get('/payments', [EstablishmentSchoolFeeController::class, 'payments'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:finance.view'])
                    ->name('payments.index');

                Route::get('/payments/{payment}/receipt', [EstablishmentSchoolFeeController::class, 'receipt'])
                    ->whereNumber('establishment')
                    ->whereNumber('payment')
                    ->middleware(['subscription.active', 'permission:finance.view'])
                    ->name('payments.receipt');

                Route::post('/payments', [EstablishmentSchoolFeeController::class, 'collect'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:finance.collect'])
                    ->name('payments.store');

                Route::get('/school-fee-mobile/settings', [EstablishmentSchoolFeeMobileSettingsController::class, 'show'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:finance.view'])
                    ->name('school-fee-mobile.settings.show');

                Route::put('/school-fee-mobile/settings', [EstablishmentSchoolFeeMobileSettingsController::class, 'update'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:finance.manage'])
                    ->name('school-fee-mobile.settings.update');

                Route::get('/school-fee-mobile/transactions', [EstablishmentSchoolFeeMobileSettingsController::class, 'transactions'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:finance.view'])
                    ->name('school-fee-mobile.transactions');

                Route::get('/derogations', [EstablishmentDerogationController::class, 'index'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:finance.view'])
                    ->name('derogations.index');

                Route::post('/derogations/manual', [EstablishmentDerogationController::class, 'storeManual'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:finance.manage'])
                    ->name('derogations.manual.store');

                Route::post('/derogations/{derogation}/approve', [EstablishmentDerogationController::class, 'approve'])
                    ->whereNumber('establishment')
                    ->whereNumber('derogation')
                    ->middleware(['subscription.active', 'permission:finance.manage'])
                    ->name('derogations.approve');

                Route::post('/derogations/{derogation}/reject', [EstablishmentDerogationController::class, 'reject'])
                    ->whereNumber('establishment')
                    ->whereNumber('derogation')
                    ->middleware(['subscription.active', 'permission:finance.manage'])
                    ->name('derogations.reject');

                Route::post('/payments/{payment}/cancel', [EstablishmentSchoolFeeController::class, 'cancel'])
                    ->whereNumber('establishment')
                    ->whereNumber('payment')
                    ->middleware(['subscription.active', 'permission:finance.cancel'])
                    ->name('payments.cancel');

                Route::get('/staff', [EstablishmentStaffController::class, 'index'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:staff.view'])
                    ->name('staff.index');

                Route::post('/staff', [EstablishmentStaffController::class, 'store'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:staff.manage'])
                    ->name('staff.store');

                Route::get('/staff/import/template', [EstablishmentImportController::class, 'staffTemplate'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:staff.manage'])
                    ->name('staff.import.template');

                Route::post('/staff/import', [EstablishmentImportController::class, 'staff'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:staff.manage'])
                    ->name('staff.import');

                Route::patch('/staff/{staffMember}', [EstablishmentStaffController::class, 'update'])
                    ->whereNumber('establishment')
                    ->whereNumber('staffMember')
                    ->middleware(['subscription.active', 'permission:staff.manage'])
                    ->name('staff.update');

                Route::get('/staff-functions', [EstablishmentStaffController::class, 'functions'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:staff.view'])
                    ->name('staff-functions.index');

                Route::post('/staff-functions', [EstablishmentStaffController::class, 'storeFunction'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:staff.manage'])
                    ->name('staff-functions.store');

                Route::patch('/staff-functions/{staffFunction}', [EstablishmentStaffController::class, 'updateFunction'])
                    ->whereNumber('establishment')
                    ->whereNumber('staffFunction')
                    ->middleware(['subscription.active', 'permission:staff.manage'])
                    ->name('staff-functions.update');

                Route::get('/classes', [ClassroomController::class, 'index'])
                    ->whereNumber('establishment')
                    ->middleware('subscription.active')
                    ->middleware('permission:students.view')
                    ->name('classes.index');

                Route::post('/classes', [ClassroomController::class, 'store'])
                    ->whereNumber('establishment')
                    ->middleware('subscription.active')
                    ->middleware('permission:classes.manage')
                    ->name('classes.store');

                Route::post('/classes/generate', [ClassroomController::class, 'generate'])
                    ->whereNumber('establishment')
                    ->middleware('subscription.active')
                    ->middleware('permission:classes.manage')
                    ->name('classes.generate');

                Route::patch('/classes/{classroom}', [ClassroomController::class, 'update'])
                    ->whereNumber('establishment')
                    ->whereNumber('classroom')
                    ->middleware('subscription.active')
                    ->middleware('permission:classes.manage')
                    ->name('classes.update');

                Route::get('/students', [EstablishmentStudentController::class, 'index'])
                    ->whereNumber('establishment')
                    ->middleware('subscription.active')
                    ->middleware('permission:students.view')
                    ->name('students.index');

                Route::get('/parents/search', [EstablishmentStudentController::class, 'searchParents'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:students.manage', 'throttle:60,1'])
                    ->name('parents.search');

                Route::post('/students', [EstablishmentStudentController::class, 'store'])
                    ->whereNumber('establishment')
                    ->middleware('subscription.active')
                    ->middleware('permission:students.manage')
                    ->name('students.store');

                Route::get('/students/import/template', [EstablishmentImportController::class, 'studentsTemplate'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:students.manage'])
                    ->name('students.import.template');

                Route::post('/students/import', [EstablishmentImportController::class, 'students'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:students.manage'])
                    ->name('students.import');

                Route::patch('/students/{student}', [EstablishmentStudentController::class, 'update'])
                    ->whereNumber('establishment')
                    ->whereNumber('student')
                    ->middleware('subscription.active')
                    ->middleware('permission:students.manage')
                    ->name('students.update');

                Route::get('/students/{student}', [EstablishmentStudentController::class, 'show'])
                    ->whereNumber('establishment')
                    ->whereNumber('student')
                    ->middleware('subscription.active')
                    ->middleware('permission:students.view')
                    ->name('students.show');

                Route::post('/students/{student}/class-change', [EstablishmentStudentController::class, 'changeClass'])
                    ->whereNumber('establishment')
                    ->whereNumber('student')
                    ->middleware('subscription.active')
                    ->middleware('permission:students.manage')
                    ->name('students.class-change');

                Route::post('/students/{student}/status', [EstablishmentStudentController::class, 'updateStatus'])
                    ->whereNumber('establishment')
                    ->whereNumber('student')
                    ->middleware('subscription.active')
                    ->middleware('permission:students.manage')
                    ->name('students.status');

                Route::get('/guardians', [EstablishmentStudentController::class, 'guardians'])
                    ->whereNumber('establishment')
                    ->middleware('subscription.active')
                    ->middleware('permission:guardians.view')
                    ->name('guardians.index');

                Route::post('/guardians/{guardian}/activate', [EstablishmentStudentController::class, 'activateGuardian'])
                    ->whereNumber('establishment')
                    ->whereNumber('guardian')
                    ->middleware(['subscription.active', 'permission:students.manage'])
                    ->name('guardians.activate');

                Route::get('/enrollments', [EstablishmentStudentController::class, 'enrollments'])
                    ->whereNumber('establishment')
                    ->middleware('subscription.active')
                    ->middleware('permission:students.view')
                    ->name('enrollments.index');

                Route::get('/classes/{classroom}/attendance', [EstablishmentAttendanceController::class, 'roll'])
                    ->whereNumber('establishment')
                    ->whereNumber('classroom')
                    ->middleware(['subscription.active', 'permission:attendance.view'])
                    ->name('attendance.roll');

                Route::put('/classes/{classroom}/attendance', [EstablishmentAttendanceController::class, 'saveRoll'])
                    ->whereNumber('establishment')
                    ->whereNumber('classroom')
                    ->middleware(['subscription.active', 'permission:attendance.take'])
                    ->name('attendance.roll.save');

                Route::get('/attendance/summary', [EstablishmentAttendanceController::class, 'summary'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:attendance.view'])
                    ->name('attendance.summary');

                Route::get('/attendance/trend', [EstablishmentAttendanceController::class, 'trend'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:attendance.view'])
                    ->name('attendance.trend');

                Route::get('/attendance/alerts', [EstablishmentAttendanceController::class, 'alerts'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:attendance.view'])
                    ->name('attendance.alerts');

                Route::get('/course-sessions', [EstablishmentAttendanceController::class, 'sessions'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:staff.view'])
                    ->name('course-sessions.index');

                Route::patch('/course-sessions/{assignment}/status', [EstablishmentAttendanceController::class, 'setCourseSessionStatus'])
                    ->whereNumber('establishment')
                    ->whereNumber('assignment')
                    ->middleware(['subscription.active', 'permission:staff.presence'])
                    ->name('course-sessions.status');

                Route::get('/teacher-assignments', [EstablishmentTeacherAssignmentController::class, 'index'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:staff.view'])
                    ->name('teacher-assignments.index');

                Route::get('/teacher-assignments/courses', [EstablishmentTeacherAssignmentController::class, 'courses'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:staff.manage'])
                    ->name('teacher-assignments.courses');

                Route::post('/teacher-assignments', [EstablishmentTeacherAssignmentController::class, 'store'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:staff.manage'])
                    ->name('teacher-assignments.store');

                Route::patch('/teacher-assignments/{assignment}', [EstablishmentTeacherAssignmentController::class, 'update'])
                    ->whereNumber('establishment')
                    ->whereNumber('assignment')
                    ->middleware(['subscription.active', 'permission:staff.manage'])
                    ->name('teacher-assignments.update');

                Route::get('/staff/presence', [EstablishmentAttendanceController::class, 'staffPresence'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:staff.view'])
                    ->name('staff-presence.index');

                Route::post('/staff/{staffMember}/check-in', [EstablishmentAttendanceController::class, 'checkIn'])
                    ->whereNumber('establishment')
                    ->whereNumber('staffMember')
                    ->middleware(['subscription.active', 'permission:staff.presence'])
                    ->name('staff-presence.check-in');

                Route::post('/staff/{staffMember}/check-out', [EstablishmentAttendanceController::class, 'checkOut'])
                    ->whereNumber('establishment')
                    ->whereNumber('staffMember')
                    ->middleware(['subscription.active', 'permission:staff.presence'])
                    ->name('staff-presence.check-out');

                Route::put('/staff/{staffMember}/presence', [EstablishmentAttendanceController::class, 'setStaffStatus'])
                    ->whereNumber('establishment')
                    ->whereNumber('staffMember')
                    ->middleware(['subscription.active', 'permission:staff.presence'])
                    ->name('staff-presence.status');

                Route::get('/justifications', [EstablishmentAttendanceController::class, 'justifications'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:attendance.view'])
                    ->name('justifications.index');

                Route::patch('/justifications/{id}', [EstablishmentAttendanceController::class, 'reviewJustification'])
                    ->whereNumber('establishment')
                    ->whereNumber('id')
                    ->middleware(['subscription.active', 'permission:attendance.take'])
                    ->name('justifications.review');
            });

        Route::prefix('establishments/{establishment}')
            ->name('establishments.')
            ->middleware('permission:settings.manage')
            ->group(function (): void {
                Route::get('/user-roles', [EstablishmentUserController::class, 'roles'])
                    ->whereNumber('establishment')
                    ->name('users.roles');

                Route::get('/users', [EstablishmentUserController::class, 'index'])
                    ->whereNumber('establishment')
                    ->name('users.index');

                Route::get('/teacher-candidates', [EstablishmentUserController::class, 'teacherCandidates'])
                    ->whereNumber('establishment')
                    ->name('users.teacher-candidates');

                Route::post('/users/invitations', [EstablishmentUserController::class, 'invite'])
                    ->whereNumber('establishment')
                    ->name('users.invitations.store');

                Route::patch('/users/{user}/role', [EstablishmentUserController::class, 'updateRole'])
                    ->whereNumber('establishment')
                    ->whereNumber('user')
                    ->name('users.role.update');

                Route::post('/users/{user}/invitations/resend', [EstablishmentUserController::class, 'resendInvitation'])
                    ->whereNumber('establishment')
                    ->whereNumber('user')
                    ->name('users.invitations.resend');

                Route::get('/school-years', [SchoolYearController::class, 'index'])
                    ->whereNumber('establishment')
                    ->middleware('subscription.active')
                    ->name('school-years.index');

                Route::get('/academic-periods', [EstablishmentAcademicPeriodController::class, 'index'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:students.view'])
                    ->name('academic-periods.index');

                Route::post('/academic-periods/generate-standard', [EstablishmentAcademicPeriodController::class, 'generateStandard'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:settings.manage'])
                    ->name('academic-periods.generate-standard');

                Route::post('/academic-periods', [EstablishmentAcademicPeriodController::class, 'store'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:settings.manage'])
                    ->name('academic-periods.store');

                Route::patch('/academic-periods/{academicPeriod}', [EstablishmentAcademicPeriodController::class, 'update'])
                    ->whereNumber('establishment')
                    ->whereNumber('academicPeriod')
                    ->middleware(['subscription.active', 'permission:settings.manage'])
                    ->name('academic-periods.update');

                Route::get('/academic-grading-scheme', [EstablishmentAcademicGradingSchemeController::class, 'show'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:pedagogy.view'])
                    ->name('academic-grading-scheme.show');

                Route::post('/academic-grading-scheme', [EstablishmentAcademicGradingSchemeController::class, 'store'])
                    ->whereNumber('establishment')
                    ->middleware(['subscription.active', 'permission:settings.manage'])
                    ->name('academic-grading-scheme.store');

                Route::get('/profile-options', [EstablishmentProfileOptionController::class, 'indexForEstablishment'])
                    ->whereNumber('establishment')
                    ->middleware('subscription.active')
                    ->name('profile-options.index');

                Route::get('/academic-module-catalog', [EstablishmentProfileController::class, 'moduleCatalog'])
                    ->whereNumber('establishment')
                    ->middleware('subscription.active')
                    ->name('academic-module-catalog.index');

                Route::post('/profile', [EstablishmentProfileController::class, 'store'])
                    ->whereNumber('establishment')
                    ->middleware('subscription.active')
                    ->name('profile.store');

                Route::post('/school-years', [SchoolYearController::class, 'store'])
                    ->whereNumber('establishment')
                    ->middleware('subscription.active')
                    ->name('school-years.store');

                Route::patch('/school-years/{schoolYear}', [SchoolYearController::class, 'update'])
                    ->whereNumber('establishment')
                    ->whereNumber('schoolYear')
                    ->middleware('subscription.active')
                    ->name('school-years.update');

                Route::get('/school-years/{schoolYear}/structure', [AcademicStructureController::class, 'index'])
                    ->whereNumber('establishment')
                    ->whereNumber('schoolYear')
                    ->middleware('subscription.active')
                    ->name('school-years.structure.index');

                Route::post('/school-years/{schoolYear}/structure/complete-template', [AcademicStructureController::class, 'completeTemplate'])
                    ->whereNumber('establishment')
                    ->whereNumber('schoolYear')
                    ->middleware('subscription.active')
                    ->name('school-years.structure.complete-template');

                Route::post('/school-years/{schoolYear}/structure', [AcademicStructureController::class, 'store'])
                    ->whereNumber('establishment')
                    ->whereNumber('schoolYear')
                    ->middleware('subscription.active')
                    ->name('school-years.structure.store');

                Route::patch('/academic-structure-nodes/{node}', [AcademicStructureController::class, 'update'])
                    ->whereNumber('establishment')
                    ->whereNumber('node')
                    ->middleware('subscription.active')
                    ->name('academic-structure-nodes.update');
            });

        Route::prefix('establishments/{establishment}')
            ->name('establishments.')
            ->whereNumber('establishment')
            ->middleware(['subscription.active', 'permission:pedagogy.view'])
            ->group(function (): void {
                Route::get('/academic-courses/for-teaching', [EstablishmentAcademicCourseController::class, 'index'])
                    ->name('academic-courses.for-teaching');

                Route::get('/academic-courses', [EstablishmentAcademicCourseController::class, 'index'])
                    ->name('academic-courses.index');

                Route::get('/evaluations', [EstablishmentAcademicEvaluationController::class, 'index'])
                    ->name('evaluations.index');

            });

        Route::prefix('establishments/{establishment}')
            ->name('establishments.')
            ->whereNumber('establishment')
            ->middleware(['subscription.active', 'permission:pedagogy.manage'])
            ->group(function (): void {
                Route::post('/academic-courses', [EstablishmentAcademicCourseController::class, 'store'])
                    ->name('academic-courses.store');

                Route::patch('/academic-courses/{academicCourse}', [EstablishmentAcademicCourseController::class, 'update'])
                    ->whereNumber('academicCourse')
                    ->name('academic-courses.update');

                Route::post('/evaluations', [EstablishmentAcademicEvaluationController::class, 'store'])
                    ->name('evaluations.store');
            });

        Route::prefix('establishments/{establishment}')
            ->name('establishments.')
            ->whereNumber('establishment')
            ->middleware(['subscription.active', 'permission:pedagogy.grade'])
            ->group(function (): void {
                Route::get('/evaluations/{evaluation}/grades', [EstablishmentAcademicEvaluationController::class, 'gradeSheet'])
                    ->whereNumber('evaluation')
                    ->name('evaluations.grades.show');

                Route::put('/evaluations/{evaluation}/grades', [EstablishmentAcademicEvaluationController::class, 'saveGrades'])
                    ->whereNumber('evaluation')
                    ->name('evaluations.grades.update');

            });

        Route::prefix('establishments/{establishment}')
            ->name('establishments.')
            ->whereNumber('establishment')
            ->middleware(['subscription.active', 'permission:pedagogy.validate'])
            ->group(function (): void {
                Route::get('/report-cards/preview', EstablishmentReportCardPreviewController::class)
                    ->name('report-cards.preview');

                Route::get('/report-cards/classes', [EstablishmentReportCardPreviewController::class, 'classes'])
                    ->name('report-cards.classes');

                Route::post('/evaluations/{evaluation}/validate', [EstablishmentAcademicEvaluationController::class, 'validateEvaluation'])
                    ->whereNumber('evaluation')
                    ->name('evaluations.validate');
            });

        Route::prefix('platform')
            ->name('platform.')
            ->middleware('permission:platform.dashboard')
            ->group(function (): void {
                Route::get('/dashboard', [PlatformDashboardController::class, 'show'])->name('dashboard.show');
            });

        Route::prefix('platform')
            ->name('platform.')
            ->middleware('permission:platform.users.manage')
            ->group(function (): void {
                Route::get('/roles', [PlatformUserController::class, 'roles'])->name('roles.index');
                Route::get('/users', [PlatformUserController::class, 'index'])->name('users.index');
                Route::post('/users', [PlatformUserController::class, 'store'])->name('users.store');
            });

        Route::prefix('platform')
            ->name('platform.')
            ->middleware('permission:platform.organizations.manage')
            ->group(function (): void {
                Route::apiResource('organizations', OrganizationController::class)
                    ->only(['index', 'store']);

                Route::get('/establishments', [EstablishmentController::class, 'index'])
                    ->name('establishments.index');

                Route::post('/establishments', [EstablishmentController::class, 'store'])
                    ->name('establishments.store');

                Route::get('/establishment-profile-options', [EstablishmentProfileOptionController::class, 'index'])
                    ->name('establishment-profile-options.index');

                Route::post('/establishment-profile-options', [EstablishmentProfileOptionController::class, 'store'])
                    ->name('establishment-profile-options.store');

                Route::patch('/establishment-profile-options/{option}', [EstablishmentProfileOptionController::class, 'update'])
                    ->whereNumber('option')
                    ->name('establishment-profile-options.update');

            });

        Route::prefix('platform')
            ->name('platform.')
            ->middleware('permission:platform.subscriptions.manage')
            ->group(function (): void {
                Route::get('/establishment-subscriptions', [SubscriptionPlanController::class, 'subscriptions'])->name('establishment-subscriptions.index');
                Route::get('/subscription-plans', [SubscriptionPlanController::class, 'index'])->name('subscription-plans.index');
                Route::post('/subscription-plans', [SubscriptionPlanController::class, 'store'])->name('subscription-plans.store');
                Route::patch('/subscription-plans/{plan}', [SubscriptionPlanController::class, 'update'])
                    ->whereNumber('plan')
                    ->name('subscription-plans.update');
            });

        Route::prefix('platform')
            ->name('platform.')
            ->middleware('permission:platform.subscriptions.manage')
            ->group(function (): void {
                Route::get('/exchange-rates', [PlatformExchangeRateController::class, 'index'])->name('exchange-rates.index');
                Route::post('/exchange-rates', [PlatformExchangeRateController::class, 'store'])->name('exchange-rates.store');
            });

        Route::prefix('organizations/{organization}')
            ->name('organizations.')
            ->whereNumber('organization')
            ->middleware('permission:org.dashboard')
            ->group(function (): void {
                Route::get('/dashboard', [DashboardController::class, 'organization'])
                    ->name('dashboard.show');
            });

        Route::prefix('establishments/{establishment}')
            ->name('establishments.')
            ->whereNumber('establishment')
            ->middleware('permission:school.dashboard')
            ->group(function (): void {
                Route::get('/dashboard', [DashboardController::class, 'establishment'])
                    ->name('dashboard.show');
            });

        Route::prefix('organizations/{organization}')
            ->name('organizations.')
            ->whereNumber('organization')
            ->middleware('permission:org.schools.view')
            ->group(function (): void {
                Route::get('/establishments', [OrganizationEstablishmentController::class, 'index'])
                    ->name('establishments.index');
            });

        Route::prefix('organizations/{organization}')
            ->name('organizations.')
            ->whereNumber('organization')
            ->middleware('permission:org.schools.manage')
            ->group(function (): void {
                Route::post('/establishments', [OrganizationEstablishmentController::class, 'store'])
                    ->name('establishments.store');

                Route::patch('/establishments/{establishment}', [OrganizationEstablishmentController::class, 'update'])
                    ->whereNumber('establishment')
                    ->name('establishments.update');
            });

        Route::prefix('organizations/{organization}')
            ->name('organizations.')
            ->whereNumber('organization')
            ->middleware('permission:org.users.manage')
            ->group(function (): void {
                Route::get('/user-roles', [OrganizationUserController::class, 'roles'])->name('users.roles');
                Route::get('/users', [OrganizationUserController::class, 'index'])->name('users.index');
                Route::post('/users/invitations', [OrganizationUserController::class, 'invite'])->name('users.invitations.store');
                Route::post('/users/{user}/invitations/resend', [OrganizationUserController::class, 'resendInvitation'])
                    ->whereNumber('user')
                    ->name('users.invitations.resend');
            });

        Route::prefix('organizations/{organization}')
            ->name('organizations.')
            ->whereNumber('organization')
            ->middleware('permission:org.billing.view')
            ->group(function (): void {
                Route::get('/subscription', [OrganizationSubscriptionController::class, 'show'])->name('subscription.show');
            });

        Route::prefix('organizations/{organization}')
            ->name('organizations.')
            ->whereNumber('organization')
            ->middleware('permission:org.billing.manage')
            ->group(function (): void {
                Route::post('/subscription/plan', [OrganizationSubscriptionController::class, 'choosePlan'])->name('subscription.plan');
            });

        Route::prefix('establishments/{establishment}')
            ->name('establishments.')
            ->whereNumber('establishment')
            ->middleware('permission:org.billing.manage')
            ->group(function (): void {
                Route::post('/subscription/payments', [OrganizationSubscriptionController::class, 'checkout'])->name('subscription.payments.store');
            });

        Route::prefix('establishments/{establishment}')
            ->name('establishments.')
            ->whereNumber('establishment')
            ->middleware('permission:org.billing.view')
            ->group(function (): void {
                Route::get('/subscription/payments/{payment}', [OrganizationSubscriptionController::class, 'paymentStatus'])
                    ->whereNumber('payment')
                    ->name('subscription.payments.show');
            });

        if (app()->environment('local', 'testing')) {
            Route::prefix('establishments/{establishment}')
                ->name('establishments.')
                ->whereNumber('establishment')
                ->middleware('permission:org.billing.manage')
                ->group(function (): void {
                    Route::post('/subscription/payments/{payment}/simulate', [OrganizationSubscriptionController::class, 'simulatePayment'])
                        ->whereNumber('payment')
                        ->name('subscription.payments.simulate');
                });
        }
    });
});
