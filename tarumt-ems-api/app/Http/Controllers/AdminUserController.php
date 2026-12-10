<?php

namespace App\Http\Controllers;

use App\Contracts\AccountManagementInterface;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminUserController extends Controller
{
    private AccountManagementInterface $accounts;

    public function __construct(
        AccountManagementInterface $accounts
    ) {
        $this->accounts = $accounts;
    }

    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'search' => ['nullable', 'string', 'max:150'],
            'role' => ['nullable', 'in:admin,member,organizer'],
            'status' => ['nullable', 'in:active,inactive,suspended'],
            'page' => ['sometimes', 'integer', 'min:1', 'max:2147483647'],
        ]);

        return response()->json(
            $this->accounts->getUsers(
                $request->user(),
                $validated['search'] ?? null,
                $validated['role'] ?? null,
                $validated['status'] ?? null
            )
        );
    }

    public function show(
        Request $request,
        int $id
    ): JsonResponse {
        return response()->json(
            $this->accounts->getUser(
                $request->user(),
                $id
            )
        );
    }

    public function updateRole(
        Request $request,
        int $id
    ): JsonResponse {
        $validated = $request->validate([
            'role' => ['required', 'in:member,organizer'],
        ]);

        $user = $this->accounts->changeRole(
            $request->user(),
            $id,
            $validated['role']
        );

        return response()->json([
            'message' => 'User role updated successfully.',
            'user' => $user,
        ]);
    }

    public function updateStatus(
        Request $request,
        int $id
    ): JsonResponse {
        $validated = $request->validate([
            'status' => [
                'required',
                'in:active,inactive,suspended',
            ],
        ]);

        $user = $this->accounts->changeStatus(
            $request->user(),
            $id,
            $validated['status']
        );

        return response()->json([
            'message' => 'Account status updated successfully.',
            'user' => $user,
        ]);
    }
}
