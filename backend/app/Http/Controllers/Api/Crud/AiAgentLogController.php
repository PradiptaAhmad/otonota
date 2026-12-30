<?php

namespace App\Http\Controllers\Api\Crud;

use App\Models\AiAgentLog;
use Illuminate\Validation\Rule;

class AiAgentLogController extends BaseCrudController
{
    protected string $modelClass = AiAgentLog::class;

    protected array $enumFilters = [
        'workflow_type' => ['RESTOCK_PLAN', 'RECEIPT_RECONCILE', 'ALT_SUPPLIER'],
        'status' => ['SUCCESS', 'ERROR', 'TIMEOUT'],
    ];

    protected array $filterableColumns = ['store_id', 'triggered_by', 'session_id', 'tool_name'];

    protected array $searchableColumns = ['tool_name', 'reasoning_text', 'session_id'];

    protected array $allowedRelations = ['store', 'triggeredBy'];

    protected function sortableColumns(): array
    {
        return [
            'id',
            'store_id',
            'triggered_by',
            'session_id',
            'workflow_type',
            'step_number',
            'tool_name',
            'status',
            'duration_ms',
            'created_at',
        ];
    }

    protected function storeRules(): array
    {
        return [
            'store_id' => ['required', 'integer', 'exists:stores,id'],
            'triggered_by' => ['nullable', 'integer', 'exists:users,id'],
            'session_id' => ['required', 'uuid'],
            'workflow_type' => ['required', Rule::in(['RESTOCK_PLAN', 'RECEIPT_RECONCILE', 'ALT_SUPPLIER'])],
            'step_number' => ['required', 'integer', 'min:1'],
            'tool_name' => ['nullable', 'string', 'max:64'],
            'input_payload' => ['nullable', 'array'],
            'output_payload' => ['nullable', 'array'],
            'reasoning_text' => ['nullable', 'string'],
            'status' => ['required', Rule::in(['SUCCESS', 'ERROR', 'TIMEOUT'])],
            'duration_ms' => ['nullable', 'integer', 'min:0'],
        ];
    }

    protected function updateRules(int|string $id): array
    {
        return [
            'store_id' => ['sometimes', 'integer', 'exists:stores,id'],
            'triggered_by' => ['nullable', 'integer', 'exists:users,id'],
            'session_id' => ['sometimes', 'uuid'],
            'workflow_type' => ['sometimes', Rule::in(['RESTOCK_PLAN', 'RECEIPT_RECONCILE', 'ALT_SUPPLIER'])],
            'step_number' => ['sometimes', 'integer', 'min:1'],
            'tool_name' => ['nullable', 'string', 'max:64'],
            'input_payload' => ['nullable', 'array'],
            'output_payload' => ['nullable', 'array'],
            'reasoning_text' => ['nullable', 'string'],
            'status' => ['sometimes', Rule::in(['SUCCESS', 'ERROR', 'TIMEOUT'])],
            'duration_ms' => ['nullable', 'integer', 'min:0'],
        ];
    }
}
