<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class UserMfaChallenge extends Model
{
    protected $guarded = ['*'];
    protected $hidden = ['challenge_digest', 'payload'];

    protected function casts(): array
    {
        return ['payload' => 'encrypted:array'];
    }
}
