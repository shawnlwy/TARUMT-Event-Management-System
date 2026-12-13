<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Http\Controllers;

use App\Contracts\AccountManagementInterface;
use App\Http\Requests\UpdateProfilePhotoRequest;
use App\Http\Requests\UpdateProfileRequest;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ProfileController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        return response()->json(
            $request->user()->load('role')
        );
    }

    public function showPhoto(Request $request): StreamedResponse
    {
        return $this->photoResponse($request->user());
    }

    public function showUserPhoto(
        Request $request,
        AccountManagementInterface $accounts,
        int $id
    ): StreamedResponse {
        return $this->photoResponse($accounts->getUser($request->user(), $id));
    }

    private function photoResponse(User $user): StreamedResponse
    {
        $path = $this->storedPhotoPath($user, $user->profile_photo_url);
        $disk = Storage::disk('public');
        abort_unless($path && $disk->exists($path), 404, 'Profile photo not found.');

        $mime = match (strtolower(pathinfo($path, PATHINFO_EXTENSION))) {
            'jpg', 'jpeg' => 'image/jpeg',
            'png' => 'image/png',
            'webp' => 'image/webp',
        };

        return $disk->response($path, null, [
            'Content-Type' => $mime,
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function update(
        UpdateProfileRequest $request
    ): JsonResponse {
        $user = $request->user();

        $user->update(
            $request->safe()->only([
                'full_name',
                'phone',
            ])
        );

        return response()->json([
            'message' => 'Profile updated successfully.',
            'user' => $user->refresh()->load('role'),
        ], 200);
    }

    public function uploadPhoto(
        UpdateProfilePhotoRequest $request
    ): JsonResponse {
        $user = $request->user();

        $oldPhoto = $user->profile_photo_url;

        $path = $request->file('photo')->store(
            'profile-photos/'.$user->id,
            'public'
        );

        if (! $path) {
            return response()->json([
                'message' => 'Unable to upload profile photo.',
            ], 500);
        }

        try {
            $user->profile_photo_url = '/storage/'.$path;
            $user->save();
        } catch (\Throwable $exception) {
            Storage::disk('public')->delete($path);

            throw $exception;
        }

        $this->deleteStoredPhoto($user, $oldPhoto);

        return response()->json([
            'message' => 'Profile photo uploaded successfully.',
            'user' => $user->refresh()->load('role'),
        ], 200);
    }

    public function removePhoto(
        Request $request
    ): JsonResponse {
        $user = $request->user();

        $oldPhoto = $user->profile_photo_url;

        $user->profile_photo_url = null;
        $user->save();

        $this->deleteStoredPhoto($user, $oldPhoto);

        return response()->json([
            'message' => 'Profile photo removed successfully.',
            'user' => $user->refresh()->load('role'),
        ], 200);
    }

    private function deleteStoredPhoto(User $user, ?string $url): void
    {
        $path = $this->storedPhotoPath($user, $url);
        if ($path !== null) {
            Storage::disk('public')->delete($path);
        }
    }

    private function storedPhotoPath(User $user, ?string $url): ?string
    {
        $prefix = '/storage/profile-photos/'.$user->id.'/';
        if (! $url || ! str_starts_with($url, $prefix)) {
            return null;
        }

        $filename = substr($url, strlen($prefix));
        if (! preg_match('/^[a-zA-Z0-9]{40}\.(jpg|jpeg|png|webp)$/D', $filename)) {
            return null;
        }

        return 'profile-photos/'.$user->id.'/'.$filename;
    }
}
