<?php

/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\EventStatusChange;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class EventStatusChangeController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $input = $request->validate([
            'page' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:50'],
        ]);

        return response()->json(EventStatusChange::query()->latest()
            ->orderByDesc('id')->paginate($input['per_page'] ?? 10));
    }
}
