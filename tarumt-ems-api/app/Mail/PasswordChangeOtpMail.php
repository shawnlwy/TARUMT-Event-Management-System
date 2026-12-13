<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Mail;

use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;

class PasswordChangeOtpMail extends Mailable
{
    public function __construct(
        public string $fullName,
        public string $otp,
        public int $expiryMinutes = 5
    ) {}

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: 'TAR UMT EMS - Password Change Verification Code',
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.password-change-otp',
            text: 'emails.password-change-otp-text',
        );
    }

    public function attachments(): array
    {
        return [];
    }
}
