<?php

/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Event;
use App\Models\EventImage;
use App\Services\ImageValidationService;
use Illuminate\Http\Request;

class EventImageController extends Controller
{
    public function __construct(protected ImageValidationService $imageValidator) {}

    /**
     * Organizer: Upload one or more base64 images (banner or during-event gallery).
     * POST /api/events/{id}/images
     */
    public function store(Request $request, int $id)
    {
        $event = Event::findOrFail($id);

        if (!$event->canBeManagedBy($request->user())) {
            return response()->json(['message' => 'Unauthorized: You do not own this event.'], 403);
        }

        $validated = $request->validate([
            'type'             => 'required|in:banner,gallery',
            'images'           => 'required|array|min:1|max:10',
            'images.*.data'    => 'required|string',
            'images.*.caption' => 'nullable|string|max:255',
        ]);

        if ($validated['type'] === 'banner' && !in_array($event->status, ['draft', 'revision_requested', 'approved'])) {
            return response()->json([
                'message' => 'Banner images can only be uploaded while the event is draft, revision_requested, or approved.',
            ], 422);
        }

        if ($validated['type'] === 'gallery' && !in_array($event->status, ['published', 'completed'])) {
            return response()->json([
                'message' => 'Event photographs can only be uploaded when the event is published or completed.',
            ], 422);
        }

        $nextOrder = (int) $event->images()->where('type', $validated['type'])->max('sort_order') + 1;
        $created   = [];

        foreach (array_values($validated['images']) as $index => $item) {
            $parsed = $this->imageValidator->validateBase64($item['data'], "images.{$index}.data");

            $created[] = $event->images()->create([
                'type'       => $validated['type'],
                'image_data' => $parsed['image_data'],
                'mime_type'  => $parsed['mime_type'],
                'file_size'  => $parsed['file_size'],
                'caption'    => $item['caption'] ?? null,
                'sort_order' => $nextOrder + $index,
            ]);
        }

        return response()->json([
            'message' => count($created) . ' image(s) uploaded successfully.',
            'images'  => $created,
        ], 201);
    }

    /**
     * Organizer: Delete an image from an event.
     * DELETE /api/events/{id}/images/{image}
     */
    public function destroy(Request $request, int $id, EventImage $image)
    {
        $event = Event::findOrFail($id);

        if (!$event->canBeManagedBy($request->user())) {
            return response()->json(['message' => 'Unauthorized: You do not own this event.'], 403);
        }

        if ($image->event_id !== $event->id) {
            return response()->json(['message' => 'Image does not belong to this event.'], 404);
        }

        if ($image->type === 'banner' && in_array($event->status, ['published', 'completed']) && $event->bannerImages()->count() <= 1) {
            return response()->json([
                'message' => 'Cannot remove the last banner image from a published or completed event.',
            ], 422);
        }

        $image->delete();

        return response()->json(['message' => 'Image deleted successfully.']);
    }
}
