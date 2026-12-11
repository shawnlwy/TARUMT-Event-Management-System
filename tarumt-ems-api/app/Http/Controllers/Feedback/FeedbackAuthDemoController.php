<?php

/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Description: Standalone Sanctum token login helper for Module 5 development & RBAC demo testing.
 *              Isolated under /api/feedback-auth/* to avoid route conflicts with Module 1.
 */

namespace App\Http\Controllers\Feedback;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class FeedbackAuthDemoController extends Controller
{
    /**
     * List available seeded demo accounts (non-sensitive fields only) for easy RBAC switching in dev.
     */
    public function demoUsers(): JsonResponse
    {
        $users = User::with('role:id,name')
            ->where('status', 'active')
            ->orderBy('role_id')
            ->get(['id', 'role_id', 'university_id', 'full_name', 'email', 'faculty']);

        return response()->json([
            'status' => 'success',
            'data' => $users->map(fn (User $u) => [
                'id' => $u->id,
                'university_id' => $u->university_id,
                'full_name' => $u->full_name,
                'email' => $u->email,
                'faculty' => $u->faculty,
                'role' => $u->role?->name,
            ]),
        ]);
    }

    /**
     * Authenticate with email + password and issue a Laravel Sanctum Bearer token.
     */
    public function login(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        $user = User::with('role:id,name')->where('email', $credentials['email'])->first();

        if (!$user || !Hash::check($credentials['password'], $user->password)) {
            return response()->json([
                'status' => 'error',
                'message' => 'Invalid email or password.',
            ], 401);
        }

        if ($user->status !== 'active') {
            return response()->json([
                'status' => 'error',
                'message' => 'Account is not active.',
            ], 403);
        }

        $token = $user->createToken('module5-feedback-token')->plainTextToken;
        $user->update(['last_login_at' => now()]);

        return response()->json([
            'status' => 'success',
            'data' => [
                'token' => $token,
                'user' => [
                    'id' => $user->id,
                    'university_id' => $user->university_id,
                    'full_name' => $user->full_name,
                    'email' => $user->email,
                    'faculty' => $user->faculty,
                    'role' => $user->role?->name,
                ],
            ],
        ]);
    }

    /**
     * Revoke the active Sanctum token on logout.
     */
    public function logout(Request $request): JsonResponse
    {
        $request->user()?->currentAccessToken()?->delete();

        return response()->json([
            'status' => 'success',
            'message' => 'Logged out successfully.',
        ]);
    }
}
