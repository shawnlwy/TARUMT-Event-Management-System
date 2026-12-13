<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Http\Controllers;

use App\Contracts\AccountManagementInterface;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Mail;
use Throwable;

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
            'name' => ['nullable', 'string', 'max:150'],
            'email' => ['nullable', 'string', 'max:150'],
            'university_id' => ['nullable', 'string', 'max:150'],
            'role' => ['nullable', 'in:admin,member,organizer'],
            'status' => ['nullable', 'in:active,inactive,suspended,archived'],
            'page' => ['sometimes', 'integer', 'min:1', 'max:2147483647'],
            'sort' => ['sometimes', 'in:oldest,newest,name_asc,name_desc,university_id_asc,university_id_desc,role_asc,role_desc,status_asc,status_desc'],
        ]);

        return response()->json(
            $this->accounts->getUsers(
                $request->user(),
                $validated['search'] ?? null,
                $validated['role'] ?? null,
                $validated['status'] ?? null,
                $validated['sort'] ?? 'oldest',
                array_intersect_key($validated, array_flip(['name', 'email', 'university_id']))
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

    public function store(Request $request): JsonResponse
    {
        $user = $this->accounts->createMember($request->user(), $request->all());
        $sent = false;
        try {
            Mail::raw(
                'Your TAR UMT EMS account is ready. Open the EMS sign-in page, select Forgot Password, and use the verification code sent to this email to set your own password. Never share your verification code.',
                fn ($message) => $message->to($user->email)->subject('TAR UMT EMS account invitation')
            );
            $sent = true;
        } catch (Throwable $exception) {
            report($exception);
        }

        return response()->json([
            'message' => $sent
                ? 'Member created. Invitation submitted to the mail service.'
                : 'Member created, but the invitation could not be sent. Ask the member to use Forgot Password.',
            'invitation_sent' => $sent,
            'user' => $user,
        ], 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        return response()->json([
            'message' => 'User information updated successfully.',
            'user' => $this->accounts->updateProfile($request->user(), $id, $request->all()),
        ]);
    }

    public function archive(Request $request, int $id): JsonResponse
    {
        return response()->json([
            'message' => 'Account archived. Historical records are retained.',
            'user' => $this->accounts->archive($request->user(), $id),
        ]);
    }

    public function restore(Request $request, int $id): JsonResponse
    {
        return response()->json([
            'message' => 'Account restored as inactive. Reactivate it separately when appropriate.',
            'user' => $this->accounts->restore($request->user(), $id),
        ]);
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
