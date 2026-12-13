<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Http\Requests;

use App\Support\NewPasswordPolicy;
use Illuminate\Foundation\Http\FormRequest;

class ChangePasswordRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function rules(): array
    {
        return [
            'current_password' => [
                'required',
                'string',
                'max:72',
                function ($attribute, $value, $fail) {
                    if (strlen($value) > 72 || str_contains($value, "\0")) {
                        $fail('The current password is invalid.');
                    }
                },
            ],

            'password' => [...NewPasswordPolicy::rules(), 'different:current_password'],
        ];
    }

    public function messages(): array
    {
        return [
            'password.regex' => 'Use at least one uppercase letter, lowercase letter, number and symbol.',
        ];
    }
}
