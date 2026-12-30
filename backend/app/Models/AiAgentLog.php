<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AiAgentLog extends Model
{
    public const UPDATED_AT = null;

    protected $fillable = [
        'store_id',
        'triggered_by',
        'session_id',
        'workflow_type',
        'step_number',
        'tool_name',
        'input_payload',
        'output_payload',
        'reasoning_text',
        'status',
        'duration_ms',
        'created_at',
    ];

    protected $casts = [
        'step_number' => 'integer',
        'input_payload' => 'array',
        'output_payload' => 'array',
        'duration_ms' => 'integer',
        'created_at' => 'datetime',
    ];

    public function store(): BelongsTo
    {
        return $this->belongsTo(Store::class);
    }

    public function triggeredBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'triggered_by');
    }
}
