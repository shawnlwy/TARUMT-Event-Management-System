<?php

use App\Http\Controllers\AdminUserController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\MemberSearchController;
use App\Http\Controllers\PasswordController;
use App\Http\Controllers\ProfileController;
use App\Http\Middleware\EnsureAccountIsActive;
use Illuminate\Support\Facades\Route;

Route::post('/register', [AuthController::class, 'register'])
    ->middleware('throttle:10,1,registration-start');

Route::post('/register/resend', [AuthController::class, 'resendRegistration'])
    ->middleware('throttle:10,1,registration-resend');

Route::post('/register/verify', [AuthController::class, 'verifyRegistration'])
    ->middleware('throttle:15,1,registration-verify');

Route::post('/login', [AuthController::class, 'login'])
    ->middleware('throttle:30,1,login');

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
        EnsureAccountIsActive::class
    )->group(function () {

        Route::get('/user', [
            ProfileController::class,
            'show',
        ]);

        Route::put('/profile', [
            ProfileController::class,
            'update',
        ]);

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

        Route::get('/members/search', [
            MemberSearchController::class,
            'index',
        ])->middleware('throttle:60,1,member-search');

        Route::prefix('admin')->group(function () {

            Route::get('/users', [
                AdminUserController::class,
                'index',
            ]);

            Route::get('/users/{id}', [
                AdminUserController::class,
                'show',
            ])->whereNumber('id');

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
