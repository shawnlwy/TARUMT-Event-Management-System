<?php

namespace App\Contracts;

interface AttendanceHistoryInterface
{
    public function getHistory(int $userId): array;
}