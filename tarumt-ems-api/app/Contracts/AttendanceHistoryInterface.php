<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Contracts;

interface AttendanceHistoryInterface
{
    public function getHistory(int $userId): array;
}