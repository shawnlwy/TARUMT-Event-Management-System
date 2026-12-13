<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateProfileRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function rules(): array
    {
        return [
            'full_name' => [
                'required',
                'string',
                'max:150',
            ],

            'phone' => [
                'nullable',
                'string',
                'max:20',
            ],

            'faculty' => ['missing'],

            'id' => ['prohibited'],
            'role_id' => ['prohibited'],
            'status' => ['prohibited'],
            'email' => ['prohibited'],
            'university_id' => ['prohibited'],
            'password' => ['prohibited'],
            'profile_photo_url' => ['prohibited'],
        ];
    }
}
