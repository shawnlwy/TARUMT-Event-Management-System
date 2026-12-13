<?php

/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\EventCategory;
use Illuminate\Http\Request;

class EventCategoryController extends Controller
{
    /**
     * Public / Organizer: List all categories for dropdowns & search filters.
     * GET /api/categories
     */
    public function index()
    {
        $categories = EventCategory::withCount('events')
            ->orderBy('name')
            ->get();

        return response()->json(['data' => $categories]);
    }

    /**
     * Admin: Create a new event category.
     * POST /api/admin/categories
     */
    public function store(Request $request)
    {
        if ($request->user()->role?->name !== 'admin') {
            return response()->json(['message' => 'Unauthorized: Admin access required.'], 403);
        }

        $validated = $request->validate([
            'name'        => 'required|string|max:100|unique:event_categories,name',
            'description' => 'nullable|string|max:255',
        ]);

        $category = EventCategory::create($validated);

        return response()->json([
            'message'  => 'Category created successfully.',
            'category' => $category,
        ], 201);
    }

    /**
     * Admin: Update an existing event category.
     * PUT /api/admin/categories/{category}
     */
    public function update(Request $request, EventCategory $category)
    {
        if ($request->user()->role?->name !== 'admin') {
            return response()->json(['message' => 'Unauthorized: Admin access required.'], 403);
        }

        $validated = $request->validate([
            'name'        => 'required|string|max:100|unique:event_categories,name,' . $category->id,
            'description' => 'nullable|string|max:255',
        ]);

        $category->update($validated);

        return response()->json([
            'message'  => 'Category updated successfully.',
            'category' => $category->fresh(),
        ]);
    }

    /**
     * Admin: Delete a category (blocked if any events are using it).
     * DELETE /api/admin/categories/{category}
     */
    public function destroy(Request $request, EventCategory $category)
    {
        if ($request->user()->role?->name !== 'admin') {
            return response()->json(['message' => 'Unauthorized: Admin access required.'], 403);
        }

        if ($category->events()->exists()) {
            return response()->json([
                'message' => 'Cannot delete this category because existing events are assigned to it.',
            ], 422);
        }

        $category->delete();

        return response()->json(['message' => 'Category deleted successfully.']);
    }
}