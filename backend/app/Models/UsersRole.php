<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class UsersRole extends Model
{
    use HasUuids;

    protected $table = 'usersrole';

    protected $fillable = [
        'nama',
        'grants',
    ];

    public function getGrantsList(): array
    {
        if (empty($this->grants)) {
            return [];
        }

        return array_values(array_filter(array_map('trim', explode(',', (string) $this->grants))));
    }

    public function pengguna(): HasMany
    {
        return $this->hasMany(Pengguna::class, 'usersrole_id');
    }
}
