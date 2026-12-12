<?php

namespace App\Http\Controllers;

use App\Services\AccountAuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AccountAuditLogController extends Controller
{
    public function index(Request $request, AccountAuditService $audit): JsonResponse
    {
        $validated = $request->validate([
            'action' => ['nullable', 'in:role_changed,status_changed,password_changed,password_reset,user_created,profile_updated,user_archived,user_restored'],
            'page' => ['sometimes', 'integer', 'min:1', 'max:2147483647'],
        ]);

        return response()->json($audit->getLogs($request->user(), $validated['action'] ?? null))
            ->header('Cache-Control', 'no-store, private');
    }
}
