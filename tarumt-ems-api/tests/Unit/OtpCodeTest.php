<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace Tests\Unit;

use App\Support\OtpCode;
use Tests\TestCase;

class OtpCodeTest extends TestCase
{
    public function test_generated_codes_contain_six_digits(): void
    {
        for ($i = 0; $i < 20; $i++) {
            $this->assertMatchesRegularExpression('/\A[0-9]{6}\z/', OtpCode::generate());
        }
    }

    public function test_digest_preserves_existing_challenge_hashes(): void
    {
        config(['app.key' => 'test-key']);
        foreach (['registration:challenge:012345', 'otp:email:challenge:012345', 'password-change:otp:challenge:012345'] as $value) {
            $this->assertSame(hash_hmac('sha256', $value, 'test-key'), OtpCode::digest($value));
        }
    }
}
