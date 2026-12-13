<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class UserMfaSetting extends Model
{
    protected $guarded = ['*'];

    protected $hidden = [
        'totp_secret',
        'recovery_codes',
        'last_used_totp_step',
    ];

    protected function casts(): array
    {
        return [
            'totp_secret' => 'encrypted',
            'confirmed_at' => 'datetime',
            'recovery_codes' => 'array',
            'last_used_totp_step' => 'integer',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}