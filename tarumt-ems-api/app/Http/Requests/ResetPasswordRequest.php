<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Http\Requests;

use App\Support\NewPasswordPolicy;
use Illuminate\Foundation\Http\FormRequest;

class ResetPasswordRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        if (is_string($this->email)) {
            $this->merge([
                'email' => strtolower(trim($this->email)),
            ]);
        }
    }

    public function rules(): array
    {
        return [
            'email' => [
                'required',
                'string',
                'email',
                'max:150',
            ],

            'token' => [
                'required',
                'string',
                'regex:/^[a-f0-9]{64}$/',
            ],

            'password' => NewPasswordPolicy::rules(),
        ];
    }

    public function messages(): array
    {
        return [
            'token.regex' => 'The password reset authorization is invalid.',

            'password.regex' => 'Use at least one uppercase letter, lowercase letter, number and symbol.',

            'password.min' => 'The password must contain at least 8 characters.',

            'password.max' => 'The password must not exceed 20 characters.',

            'password.confirmed' => 'The passwords do not match.',
        ];
    }
}
