<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Laravel\Sanctum\HasApiTokens;

class Pengguna extends Authenticatable
{
    use HasApiTokens;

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

    /**
     * Create a Sanctum personal access token and return its plain text value.
     *
     * @param list<string> $abilities
     */
    public function createPlainTextToken(string $name, array $abilities = ['*']): string
    {
        return $this->createToken($name, $abilities)->plainTextToken;
    }

    public function role(): BelongsTo
    {
        return $this->belongsTo(UsersRole::class, 'usersrole_id');
    }
}
