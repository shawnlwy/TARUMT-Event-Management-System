<?php

/**
 * Author: [Your Full Name] (Module 5 routes)
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Description: API route definitions for Module 5 Feedback & Evaluation and Inter-Module Web Services.
 */

use App\Http\Controllers\Feedback\FeedbackAnalyticsController;
use App\Http\Controllers\Feedback\FeedbackAuthDemoController;
use App\Http\Controllers\Feedback\FeedbackFormController;
use App\Http\Controllers\Feedback\FeedbackQuestionController;
use App\Http\Controllers\Feedback\FeedbackSubmissionController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::get('/user', function (Request $request) {
    return $request->user()->load('role');
})->middleware('auth:sanctum');

/*
|--------------------------------------------------------------------------
| Module 5: Standalone Auth Helper (Sanctum Token Auth for Demo / Testing)
|--------------------------------------------------------------------------
*/
Route::prefix('feedback-auth')->group(function () {
    Route::get('/demo-users', [FeedbackAuthDemoController::class, 'demoUsers']);
    Route::post('/login', [FeedbackAuthDemoController::class, 'login']);
    Route::post('/logout', [FeedbackAuthDemoController::class, 'logout'])->middleware('auth:sanctum');
});

/*
|--------------------------------------------------------------------------
| Module 5: Inter-Module REST Web Service (Event Rating Summary)
|--------------------------------------------------------------------------
*/
Route::get('/webservices/events/{eventId}/rating-summary', [FeedbackAnalyticsController::class, 'eventRatingSummaryWebService'])
    ->whereNumber('eventId');

/*
|--------------------------------------------------------------------------
| Module 5: Event Feedback & Evaluation Protected REST APIs
|--------------------------------------------------------------------------
*/
Route::middleware('auth:sanctum')->prefix('feedback')->group(function () {
    // 1. Feedback Form Management
    Route::get('/forms', [FeedbackFormController::class, 'index']);
    Route::post('/forms', [FeedbackFormController::class, 'store']);
    Route::get('/forms/{formId}', [FeedbackFormController::class, 'show'])->whereNumber('formId');
    Route::put('/forms/{formId}', [FeedbackFormController::class, 'update'])->whereNumber('formId');
    Route::patch('/forms/{formId}/toggle-status', [FeedbackFormController::class, 'toggleStatus'])->whereNumber('formId');
    Route::delete('/forms/{formId}', [FeedbackFormController::class, 'destroy'])->whereNumber('formId');

    // 2. Feedback Question Management
    Route::get('/forms/{formId}/questions', [FeedbackQuestionController::class, 'index'])->whereNumber('formId');
    Route::post('/forms/{formId}/questions', [FeedbackQuestionController::class, 'store'])->whereNumber('formId');
    Route::put('/forms/{formId}/questions/reorder', [FeedbackQuestionController::class, 'reorder'])->whereNumber('formId');
    Route::put('/questions/{questionId}', [FeedbackQuestionController::class, 'update'])->whereNumber('questionId');
    Route::delete('/questions/{questionId}', [FeedbackQuestionController::class, 'destroy'])->whereNumber('questionId');

    // 3, 4, 5. Feedback Submission, Event Rating & Response Management
    Route::post('/forms/{formId}/submissions', [FeedbackSubmissionController::class, 'store'])->whereNumber('formId');
    Route::get('/forms/{formId}/submissions', [FeedbackSubmissionController::class, 'index'])->whereNumber('formId');
    Route::get('/my-submissions', [FeedbackSubmissionController::class, 'mySubmissions']);
    Route::delete('/submissions/{submissionId}', [FeedbackSubmissionController::class, 'destroy'])->whereNumber('submissionId');

    // 6, 7, 8. Feedback Analysis, Statistics & Evaluation Report Export
    Route::get('/forms/{formId}/analytics', [FeedbackAnalyticsController::class, 'show'])->whereNumber('formId');
    Route::get('/forms/{formId}/report/csv', [FeedbackAnalyticsController::class, 'exportCsv'])->whereNumber('formId');
});
