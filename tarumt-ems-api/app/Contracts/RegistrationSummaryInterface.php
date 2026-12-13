<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Contracts;

interface RegistrationSummaryInterface
{
    public function getSummary(string $token): array;
}
