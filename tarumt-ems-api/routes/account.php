<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

use App\Http\Controllers\AccountAuditLogController;
use App\Http\Controllers\AdminUserController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\MemberSearchController;
use App\Http\Controllers\PasswordController;
use App\Http\Controllers\ProfileController;
use App\Http\Middleware\EnsureAccountIsActive;
use App\Http\Middleware\EnsureAdminMfaVerified;
use App\Http\Controllers\ProfileRegistrationSummaryController;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\ProfileAttendanceHistoryController;

Route::post('/register', [AuthController::class, 'register'])
    ->middleware('throttle:10,1,registration-start');

Route::post('/register/resend', [AuthController::class, 'resendRegistration'])
    ->middleware('throttle:10,1,registration-resend');

Route::post('/register/verify', [AuthController::class, 'verifyRegistration'])
    ->middleware('throttle:15,1,registration-verify');

Route::post('/login', [AuthController::class, 'login'])
    ->middleware('throttle:30,1,login');

Route::prefix('mfa')->group(function () {
    Route::post('/email/resend', [AuthController::class, 'resendMfaEmail'])
        ->middleware('throttle:10,1,mfa-email-resend');
    Route::post('/email/verify', [AuthController::class, 'verifyMfaEmail'])
        ->middleware('throttle:15,1,mfa-email-verify');
    Route::post('/complete', [AuthController::class, 'completeMfa'])
        ->middleware('throttle:15,1,mfa-complete');
});

Route::post(
    '/password/forgot',
    [PasswordController::class, 'forgot']
)->middleware('throttle:10,1,password-forgot');

Route::post(
    '/password/verify',
    [PasswordController::class, 'verify']
)->middleware('throttle:15,1,password-verify');

Route::post(
    '/password/reset',
    [PasswordController::class, 'reset']
)->middleware('throttle:5,1,password-reset');
Route::middleware('auth:sanctum')->group(function () {

    Route::post('/logout', [
        AuthController::class,
        'logout',
    ]);

    Route::middleware(
        [EnsureAccountIsActive::class, EnsureAdminMfaVerified::class]
    )->group(function () {

        Route::get('/user', [
            ProfileController::class,
            'show',
        ]);

        Route::get('/me', [ProfileController::class, 'show']);

        Route::put('/profile', [
            ProfileController::class,
            'update',
        ]);

        Route::get('/profile/photo', [ProfileController::class, 'showPhoto']);

        Route::post('/profile/photo', [
            ProfileController::class,
            'uploadPhoto',
        ]);

        Route::delete('/profile/photo', [
            ProfileController::class,
            'removePhoto',
        ]);

        Route::post('/password/change', [
            PasswordController::class,
            'change',
        ])->middleware('throttle:5,1,password-change');

        Route::post('/password/change/resend', [
            PasswordController::class,
            'resendChange',
        ])->middleware('throttle:5,1,password-change-resend');

        Route::post('/password/change/verify', [
            PasswordController::class,
            'verifyChange',
        ])->middleware('throttle:15,1,password-change-verify');

        Route::get('/profile/registration-summary', [ProfileRegistrationSummaryController::class, 'show'])
            ->middleware(['role:member,organizer', 'throttle:60,1']);

        Route::get('/profile/attendance-history', [ProfileAttendanceHistoryController::class, 'show'])
            ->middleware(['role:member,organizer', 'throttle:60,1']);

        Route::get('/members/search', [
            MemberSearchController::class,
            'index',
        ])->middleware(['role:admin,organizer', 'throttle:60,1,member-search']);

        Route::prefix('admin')->middleware('role:admin')->group(function () {

            Route::get('/audit-logs', [AccountAuditLogController::class, 'index']);

            Route::get('/users', [
                AdminUserController::class,
                'index',
            ]);

            Route::post('/users', [AdminUserController::class, 'store'])->middleware('throttle:10,1,admin-create-user');
            Route::patch('/users/{id}', [AdminUserController::class, 'update'])->whereNumber('id');
            Route::patch('/users/{id}/archive', [AdminUserController::class, 'archive'])->whereNumber('id');
            Route::patch('/users/{id}/restore', [AdminUserController::class, 'restore'])->whereNumber('id');

            Route::get('/users/{id}', [
                AdminUserController::class,
                'show',
            ])->whereNumber('id');

            Route::get('/users/{id}/photo', [ProfileController::class, 'showUserPhoto'])->whereNumber('id');

            Route::patch('/users/{id}/role', [
                AdminUserController::class,
                'updateRole',
            ])->whereNumber('id');

            Route::patch('/users/{id}/status', [
                AdminUserController::class,
                'updateStatus',
            ])->whereNumber('id');

        });

    });
});
