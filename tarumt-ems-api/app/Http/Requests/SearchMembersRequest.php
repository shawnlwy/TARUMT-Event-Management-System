<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class SearchMembersRequest extends FormRequest
{
    public function authorize(): bool
    {
        $user = $this->user();

        return $user !== null
            && $user->status === 'active'
            && in_array(
                $user->role?->name,
                ['admin', 'organizer'],
                true
            );
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'request_id' => $this->header('X-Request-ID'),
            'request_timestamp' => $this->header(
                'X-Request-Timestamp'
            ),
        ]);
    }

    public function rules(): array
    {
        return [
            'match' => ['sometimes', 'in:university_id'],

            'search' => [
                'required',
                'string',
                'min:2',
                'max:150',
            ],

            'request_id' => [
                'required',
                'uuid',
            ],

            'request_timestamp' => [
                'required',
                'date_format:Y-m-d\TH:i:sP',
            ],
        ];
    }
}
