<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Http\Controllers;

use App\Services\AccountAuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class AccountAuditLogController extends Controller
{
    public function index(Request $request, AccountAuditService $audit): JsonResponse
    {
        $validated = $request->validate([
            'action' => ['nullable', 'in:role_changed,status_changed,password_changed,password_reset,user_created,profile_updated,user_archived,user_restored'],
            'page' => ['sometimes', 'integer', 'min:1', 'max:2147483647'],
            'sort' => ['sometimes', Rule::in(AccountAuditService::SORT_COLUMNS)],
            'direction' => ['sometimes', 'in:asc,desc'],
        ]);

        return response()->json($audit->getLogs(
            $request->user(),
            $validated['action'] ?? null,
            $validated['sort'] ?? 'created_at',
            $validated['direction'] ?? 'desc',
        ))
            ->header('Cache-Control', 'no-store, private');
    }
}
