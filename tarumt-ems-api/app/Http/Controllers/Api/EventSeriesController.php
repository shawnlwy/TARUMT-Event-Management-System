<?php

/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\EventSeries;
use App\Models\User;
use Illuminate\Http\Request;

class EventSeriesController extends Controller
{
    /**
     * List series the logged-in organizer owns or is authorized to use.
     */
    public function index(Request $request)
    {
        $user = $request->user();

        $series = EventSeries::with(['owner:id,full_name,email', 'coOrganizers:id,full_name,email'])
            ->withCount('events')
            ->where('owner_id', $user->id)
            ->orWhereHas('coOrganizers', fn ($q) => $q->where('user_id', $user->id))
            ->get();

        return response()->json(['data' => $series]);
    }

    /**
     * Search active organizers by name, university ID or e-mail, for picking a
     * co-organizer or a new owner. Excludes the signed-in user.
     */
    public function searchOrganizers(Request $request)
    {
        $validated = $request->validate([
            'q' => 'required|string|min:2|max:100',
        ]);

        $keyword = str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $validated['q']);
        $pattern = '%'.$keyword.'%';

        $people = User::query()
            ->where('status', 'active')
            ->whereHas('role', fn ($q) => $q->where('name', 'organizer'))
            ->where('id', '!=', $request->user()->id)
            ->where(function ($q) use ($pattern) {
                $q->whereRaw("full_name LIKE ? ESCAPE '!'", [$pattern])
                  ->orWhereRaw("university_id LIKE ? ESCAPE '!'", [$pattern])
                  ->orWhereRaw("email LIKE ? ESCAPE '!'", [$pattern]);
            })
            ->orderBy('full_name')
            ->limit(10)
            ->get(['id', 'full_name', 'university_id', 'email', 'faculty']);

        return response()->json(['data' => $people]);
    }

    /**
     * Grant another verified Organizer permission to create editions under this series.
     */
    public function grantCoOrganizer(Request $request, EventSeries $series)
    {
        if (!$series->isControlledBy($request->user())) {
            return response()->json(['message' => 'Only the Series Owner can grant permissions.'], 403);
        }

        if (!$series->isApproved()) {
            return response()->json(['message' => 'Series must be approved before granting access.'], 422);
        }

        $validated = $request->validate([
            'user_id' => 'required|exists:users,id',
        ]);

        $targetUser = User::with('role')->findOrFail($validated['user_id']);

        if ($targetUser->role?->name !== 'organizer') {
            return response()->json(['message' => 'Target user must be a registered organizer.'], 422);
        }

        if ($targetUser->id === $series->owner_id) {
            return response()->json(['message' => 'This user is already the Series Owner.'], 422);
        }

        $series->coOrganizers()->syncWithoutDetaching([$targetUser->id]);

        return response()->json([
            'message'       => 'Co-organizer permission granted.',
            'co_organizers' => $series->coOrganizers()->select('users.id', 'users.full_name', 'users.email')->get(),
        ]);
    }

    /**
     * Revoke a Co-Organizer's permission to create future editions.
     */
    public function revokeCoOrganizer(Request $request, EventSeries $series, User $user)
    {
        if (!$series->isControlledBy($request->user())) {
            return response()->json(['message' => 'Only the Series Owner can revoke permissions.'], 403);
        }

        $series->coOrganizers()->detach($user->id);

        return response()->json(['message' => 'Co-organizer permission revoked.']);
    }

    /**
     * Retirement / Leadership Handover: transfer Series ownership to another verified Organizer.
     */
    public function transferOwnership(Request $request, EventSeries $series)
    {
        if (!$series->isControlledBy($request->user())) {
            return response()->json(['message' => 'Only the Series Owner or Admin can transfer leadership.'], 403);
        }

        $validated = $request->validate([
            'new_owner_id' => 'required|exists:users,id',
        ]);

        $newOwner = User::with('role')->findOrFail($validated['new_owner_id']);

        if ($newOwner->role?->name !== 'organizer') {
            return response()->json(['message' => 'New owner must be a registered organizer.'], 422);
        }

        $series->update(['owner_id' => $newOwner->id]);
        $series->coOrganizers()->detach($newOwner->id);

        return response()->json([
            'message' => 'Series ownership transferred successfully.',
            'series'  => $series->load('owner:id,full_name,email'),
        ]);
    }

    /**
     * Retroactively attach an existing standalone event (series_id = null) to a series owned by the user.
     */
    public function attachEvent(Request $request, EventSeries $series)
    {
        $user = $request->user();

        if ($series->owner_id !== $user->id && $user->role?->name !== 'admin') {
            return response()->json(['message' => 'Only the Series Owner can attach events to this series.'], 403);
        }

        if (!$series->isApproved()) {
            return response()->json(['message' => 'This series has not been approved yet, so events cannot be attached to it.'], 422);
        }

        $validated = $request->validate([
            'event_id'      => 'required|exists:events,id',
            'edition_label' => 'nullable|string|max:50',
        ]);

        $event = \App\Models\Event::findOrFail($validated['event_id']);

        if ($event->organizer_id !== $user->id && $user->role?->name !== 'admin') {
            return response()->json(['message' => 'You do not own the event being attached.'], 403);
        }

        if ($event->series_id !== null) {
            return response()->json(['message' => 'This event is already linked to a series.'], 422);
        }

        $event->update([
            'series_id'     => $series->id,
            'edition_label' => $validated['edition_label'] ?? $event->edition_label,
        ]);

        return response()->json([
            'message' => 'Past event linked to series successfully.',
            'event'   => $event->fresh('series'),
        ]);
    }
}