<?php

namespace App\Providers;

use App\Contracts\AccountManagementInterface;
use App\Proxies\AccountManagementProxy;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->bind(
            AccountManagementInterface::class,
            AccountManagementProxy::class
        );
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void {}
}
