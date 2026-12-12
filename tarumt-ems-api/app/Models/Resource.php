<?php

namespace App\Models;
use Illuminate\Database\Eloquent\Model;

class Resource extends Model
{
    protected $fillable = ['name', 'category', 'total_quantity', 'status'];

    protected $casts = [
        'total_quantity' => 'integer',
    ];

    public function allocations() { return $this->hasMany(EventResourceAllocation::class); }
}
