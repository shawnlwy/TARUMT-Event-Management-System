<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Mail;

use Illuminate\Mail\Mailable;

class AdminMfaOtpMail extends Mailable
{
    public function __construct(public string $otp) {}

    public function build(): self
    {
        return $this->subject('TARUMT EMS - Administrator security verification')
            ->view('emails.admin-mfa-otp');
    }
}
