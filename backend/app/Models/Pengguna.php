<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Pengguna extends Model
{
    protected $table = 'pengguna';

    protected $fillable = [
        'usersrole_id',
        'nama',
        'email',
        'password',
        'no_wa',
        'peran',
        'api_token',
        'aktif',
    ];

    protected $hidden = ['password', 'api_token'];

    protected $casts = [
        'aktif' => 'boolean',
    ];

    public function role(): BelongsTo
    {
        return $this->belongsTo(UsersRole::class, 'usersrole_id');
    }
}
