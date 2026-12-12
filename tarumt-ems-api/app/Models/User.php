<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    use HasApiTokens, HasFactory, Notifiable;

    protected $fillable = [
        'role_id', 'university_id', 'full_name', 'email',
        'password', 'phone', 'faculty', 'profile_photo_url', 'status', 'last_login_at',
    ];

    protected $hidden = ['password', 'remember_token'];

    protected function casts(): array
    {
        return ['password' => 'hashed', 'last_login_at' => 'datetime', 'archived_at' => 'datetime'];
    }

    public function role()
    {
        return $this->belongsTo(Role::class);
    }

    public function organizedEvents()
    {
        return $this->hasMany(Event::class, 'organizer_id');
    }

    public function registrations()
    {
        return $this->hasMany(EventRegistration::class);
    }

    public function feedbackSubmissions()
    {
        return $this->hasMany(FeedbackSubmission::class);
    }

    // --- Module 4 addition -------------------------------------------------

    /** True when this user's role is the given one (admin, member, organizer). */
    public function hasRole(string $name): bool
    {
        return $this->role?->name === $name;
    }
}
