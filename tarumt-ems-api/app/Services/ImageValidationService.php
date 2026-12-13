<?php

/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

namespace App\Services;

use Illuminate\Validation\ValidationException;

class ImageValidationService
{
    public const MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB

    public const ALLOWED_MIMES = [
        'image/jpeg',
        'image/png',
        'image/webp',
    ];

    /**
     * Validate a base64 image string (data URI or raw base64) and return normalized metadata.
     *
     * @return array{image_data: string, mime_type: string, file_size: int}
     */
    public function validateBase64(string $input, string $field = 'images'): array
    {
        $raw = trim($input);

        if (str_starts_with($raw, 'data:')) {
            if (!preg_match('/^data:image\/(jpeg|jpg|png|webp);base64,(.+)$/si', $raw, $matches)) {
                throw ValidationException::withMessages([
                    $field => ['Invalid image format. Only JPEG, PNG, and WebP base64 images are allowed.'],
                ]);
            }
            $raw = $matches[2];
        }

        // Quick pre-check on base64 length (~4/3 of binary) before decoding huge payloads
        if (strlen($raw) > (int) ceil(self::MAX_FILE_SIZE_BYTES * 1.4)) {
            throw ValidationException::withMessages([
                $field => ['Image exceeds the maximum allowed size of 2 MB.'],
            ]);
        }

        $binary = base64_decode($raw, true);
        if ($binary === false || $binary === '') {
            throw ValidationException::withMessages([
                $field => ['Invalid base64-encoded image data.'],
            ]);
        }

        $byteSize = strlen($binary);
        if ($byteSize > self::MAX_FILE_SIZE_BYTES) {
            throw ValidationException::withMessages([
                $field => ['Image exceeds the maximum allowed size of 2 MB.'],
            ]);
        }

        // Inspect actual binary magic bytes & dimensions (never trust client-supplied MIME)
        $imageInfo = @getimagesizefromstring($binary);
        if ($imageInfo === false || empty($imageInfo['mime']) || $imageInfo[0] < 1 || $imageInfo[1] < 1) {
            throw ValidationException::withMessages([
                $field => ['Uploaded file is not a valid image.'],
            ]);
        }

        $detectedMime = strtolower($imageInfo['mime']);
        if (!in_array($detectedMime, self::ALLOWED_MIMES, true)) {
            throw ValidationException::withMessages([
                $field => ["Unsupported image type '{$detectedMime}'. Only JPEG, PNG, and WebP are allowed."],
            ]);
        }

        return [
            'image_data' => "data:{$detectedMime};base64," . base64_encode($binary),
            'mime_type'  => $detectedMime,
            'file_size'  => $byteSize,
        ];
    }
}
