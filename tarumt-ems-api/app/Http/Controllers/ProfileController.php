<?php

namespace App\Http\Controllers;

use App\Http\Requests\UpdateProfilePhotoRequest;
use App\Http\Requests\UpdateProfileRequest;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class ProfileController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        return response()->json(
            $request->user()->load('role')
        );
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

    private function deleteStoredPhoto(
        User $user,
        ?string $url
    ): void {
        if (! $url) {
            return;
        }

        $prefix = '/storage/profile-photos/'
            .$user->id.'/';

        if (! str_starts_with($url, $prefix)) {
            return;
        }

        $filename = substr($url, strlen($prefix));

        if (! preg_match(
            '/^[a-zA-Z0-9]{40}\.(jpg|jpeg|png|webp)$/D',
            $filename
        )) {
            return;
        }

        Storage::disk('public')->delete(
            'profile-photos/'
            .$user->id.'/'
            .$filename
        );
    }
}
