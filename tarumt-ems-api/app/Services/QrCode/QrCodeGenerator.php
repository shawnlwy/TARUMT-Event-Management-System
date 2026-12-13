<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.4 QR Code Ticket Generation
 * Purpose:  Generates the random 64-character ticket token and renders it as a QR code (SVG).
 */

namespace App\Services\QrCode;

use BaconQrCode\Renderer\Image\SvgImageBackEnd;
use BaconQrCode\Renderer\ImageRenderer;
use BaconQrCode\Renderer\RendererStyle\RendererStyle;
use BaconQrCode\Writer;
use Illuminate\Support\Str;

/**
 * Generates the opaque, high-entropy token stored on an event_registration
 * row and renders it as an SVG QR code.
 *
 * Security note (mitigates threat #1 — QR token forgery/enumeration): the
 * token is 64 random characters from Str::random(), never derived from the
 * event id, user id or registration id. Nothing about a token can be guessed
 * from another token or from the IDs involved, and the `qr_token` column is
 * unique at the database level.
 */
class QrCodeGenerator
{
    /**
     * A fresh, unguessable token to store on a registration row.
     */
    public function generateToken(): string
    {
        return Str::random(64);
    }

    /**
     * Render the token as an SVG QR code (no GD/Imagick extension required).
     */
    public function renderSvg(string $token): string
    {
        $renderer = new ImageRenderer(
            new RendererStyle(240),
            new SvgImageBackEnd(),
        );

        return (new Writer($renderer))->writeString($token);
    }
}
