<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Support;

class NewPasswordPolicy
{
    public static function rules(): array
    {
        return [
            'bail', 'required', 'string', 'min:8', 'max:20', 'confirmed',
            'regex:/[A-Z]/', 'regex:/[a-z]/', 'regex:/[0-9]/',
            'regex:/[\x21-\x2F\x3A-\x40\x5B-\x60\x7B-\x7E]/',
            function ($attribute, $value, $fail) {
                if (strlen($value) > 72 || str_contains($value, "\0")) {
                    $fail('The password must not exceed 72 bytes or contain null bytes.');
                }
            },
        ];
    }
}
