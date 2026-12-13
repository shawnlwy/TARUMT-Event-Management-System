<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Http\Requests;

use App\Support\NewPasswordPolicy;
use Illuminate\Foundation\Http\FormRequest;

class RegisterRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $values = [];
        if (is_string($this->email)) {
            $values['email'] = strtolower(trim($this->email));
        }
        if (is_string($this->university_id)) {
            $values['university_id'] = strtoupper(trim($this->university_id));
        }
        $this->merge($values);
    }

    public function rules(): array
    {
        return [
            'university_id' => ['required', 'string', 'max:11', 'regex:/\A[A-Z0-9]+\z/', 'unique:users,university_id'],
            'full_name' => ['required', 'string', 'max:150'],
            'email' => ['required', 'string', 'email', 'max:150', 'unique:users,email'],
            'password' => NewPasswordPolicy::rules(),
            'phone' => ['nullable', 'string', 'max:20'],
            'faculty' => ['nullable', 'string', 'max:100', 'in:FOCS,FCCI,FAFB,FOET,FOAS,FOBE,FSSH'],
            'role_id' => ['prohibited'],
            'status' => ['prohibited'],
        ];
    }

    public function messages(): array
    {
        return [
            'university_id.regex' => 'University ID may contain only letters and numbers.',
            'password.regex' => 'Use at least one uppercase letter, lowercase letter, number and symbol.',
        ];
    }
}
