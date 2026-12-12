<?php

namespace App\States\EventStaff;

use App\Models\EventStaff;
use Symfony\Component\HttpKernel\Exception\HttpException;

abstract class EventStaffState
{
    public function __construct(protected EventStaff $staff) {}

    public function approve(int $deciderId): void
    {
        throw new HttpException(422, "Cannot approve staff application while its status is '{$this->staff->status}'.");
    }

    public function reject(int $deciderId): void
    {
        throw new HttpException(422, "Cannot reject staff application while its status is '{$this->staff->status}'.");
    }

    public function revoke(int $deciderId): void
    {
        throw new HttpException(422, "Cannot revoke staff access while its status is '{$this->staff->status}'.");
    }
}
