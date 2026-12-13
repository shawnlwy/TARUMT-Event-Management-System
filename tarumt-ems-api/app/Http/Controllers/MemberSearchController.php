<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Http\Controllers;

use App\Http\Requests\SearchMembersRequest;
use App\Services\MemberSearchService;
use Illuminate\Http\JsonResponse;

class MemberSearchController extends Controller
{
    private MemberSearchService $service;

    public function __construct(
        MemberSearchService $service
    ) {
        $this->service = $service;
    }

    public function index(
        SearchMembersRequest $request
    ): JsonResponse {
        $validated = $request->validated();

        $members = ($validated['match'] ?? null) === 'university_id'
            ? $this->service->findForWalkIn($validated['search'])
            : $this->service->search($validated['search']);

        return response()->json([
            'request_id' => $validated['request_id'],
            'request_timestamp' => $validated['request_timestamp'],

            'status' => 'success',
            'status_code' => 200,
            'response_timestamp' => now()->toIso8601String(),

            'message' => 'Members retrieved successfully.',
            'count' => $members->count(),
            'data' => $members,
        ], 200);
    }
}
