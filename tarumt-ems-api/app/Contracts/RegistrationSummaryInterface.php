<?php

namespace App\Contracts;

interface RegistrationSummaryInterface
{
    public function getSummary(string $token): array;
}
