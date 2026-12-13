<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace Tests\Unit;

use App\Services\AdminMfaService;
use PHPUnit\Framework\TestCase;
use PragmaRX\Google2FA\Google2FA;

class AdminMfaServiceTest extends TestCase
{
    public function test_totp_is_valid_only_once_per_step(): void
    {
        $totp = new Google2FA;
        $service = new AdminMfaService($totp);
        $secret = $totp->generateSecretKey(32);
        $code = $totp->getCurrentOtp($secret);
        $step = $service->matchingStep($secret, $code);
        $this->assertIsInt($step);
        $this->assertNull($service->matchingStep($secret, $code, $step));
    }

    public function test_malformed_totp_is_rejected(): void
    {
        $totp = new Google2FA;
        $service = new AdminMfaService($totp);
        $secret = $totp->generateSecretKey(32);
        $this->assertNull($service->matchingStep($secret, '12345'));
        $this->assertNull($service->matchingStep($secret, '12345a'));
    }

    public function test_recovery_codes_have_unique_digests_and_accept_case_and_separator_normalization(): void
    {
        $service = new AdminMfaService(new Google2FA);
        $codes = $service->generateRecoveryCodes();
        $this->assertCount(8, $codes);
        $this->assertCount(8, array_unique($codes));
        foreach ($codes as $code) {
            $this->assertMatchesRegularExpression('/\A[0-9A-F]{8}(?:-[0-9A-F]{8}){3}\z/', $code);
            $digest = $service->recoveryDigest($code);
            $this->assertIsString($digest);
            $this->assertSame(64, strlen($digest));
            $this->assertSame($digest, $service->recoveryDigest(strtolower(str_replace('-', '', $code))));
        }
        $this->assertNull($service->recoveryDigest('123456'));
    }
}
