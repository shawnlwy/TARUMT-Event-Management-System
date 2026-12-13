<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Http\Controllers;

use App\Http\Requests\ChangePasswordRequest;
use App\Http\Requests\ForgotPasswordRequest;
use App\Http\Requests\ResetPasswordRequest;
use App\Http\Requests\VerifyOtpRequest;
use App\Services\PasswordChangeOtpService;
use App\Services\PasswordOtpService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PasswordController extends Controller
{
    public function __construct(
        private PasswordOtpService $passwordOtpService,
        private PasswordChangeOtpService $passwordChangeOtpService
    ) {}

    public function change(ChangePasswordRequest $request): JsonResponse
    {
        return response()->json(
            $this->passwordChangeOtpService->start($request->user(), $request->validated()),
            202
        );
    }

    public function resendChange(Request $request): JsonResponse
    {
        $data = $request->validate([
            'challenge_id' => ['required', 'string', 'regex:/\A[a-f0-9]{64}\z/'],
        ]);

        return response()->json(
            $this->passwordChangeOtpService->resend($request->user(), $data['challenge_id'])
        );
    }

    public function verifyChange(Request $request): JsonResponse
    {
        $data = $request->validate([
            'challenge_id' => ['required', 'string', 'regex:/\A[a-f0-9]{64}\z/'],
            'otp' => ['required', 'string', 'regex:/\A[0-9]{6}\z/'],
        ]);

        $this->passwordChangeOtpService->verify($request->user(), $data['challenge_id'], $data['otp']);

        return response()->json([
            'message' => 'Password changed successfully. Please sign in again.',
        ]);
    }

    public function forgot(
        ForgotPasswordRequest $request
    ): JsonResponse {
        $data = $request->validated();

        $this->passwordOtpService->sendOtp(
            $data['email']
        );

        return response()->json([
            'message' => 'If an active account exists for this email, a verification code will be sent.',

            'expires_in' => 300,

            'resend_after' => 60,
        ]);
    }

    public function verify(
        VerifyOtpRequest $request
    ): JsonResponse {
        $data = $request->validated();

        $resetToken = $this->passwordOtpService->verifyOtp(
            $data['email'],
            $data['otp']
        );

        if (! $resetToken) {
            return response()->json([
                'message' => 'The verification code is invalid or expired. Please try again or request a new code.',
            ], 422);
        }

        return response()->json([
            'message' => 'Verification successful.',

            'reset_token' => $resetToken,

            'expires_in' => 300,
        ]);
    }

    public function reset(
        ResetPasswordRequest $request
    ): JsonResponse {
        $data = $request->validated();

        $successful = $this->passwordOtpService->resetPassword(
            $data['email'],
            $data['token'],
            $data['password']
        );

        if (! $successful) {
            return response()->json([
                'message' => 'The password reset authorization is invalid or expired. Please request a new verification code.',
            ], 422);
        }

        return response()->json([
            'message' => 'Password reset successfully. Please sign in with your new password.',
        ]);
    }
}
