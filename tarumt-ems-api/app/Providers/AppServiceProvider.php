<?php

namespace App\Providers;

use App\Contracts\AccountManagementInterface;
use App\Contracts\RegistrationSummaryInterface;
use App\Models\User;
use App\Policies\UserPolicy;
use App\Services\AccountManagementService;
use App\Services\EventRegistrationSummaryService;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\ServiceProvider;
use App\Contracts\AttendanceHistoryInterface;
use App\Services\AttendanceHistoryService;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->bind(AccountManagementInterface::class, AccountManagementService::class);
        $this->app->bind(RegistrationSummaryInterface::class, EventRegistrationSummaryService::class);
        $this->app->bind(AttendanceHistoryInterface::class, AttendanceHistoryService::class);
    }

    public function boot(): void
    {
        Gate::policy(User::class, UserPolicy::class);
    }
}
