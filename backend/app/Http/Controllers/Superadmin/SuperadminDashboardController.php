<?php

namespace App\Http\Controllers\Superadmin;

use App\Http\Controllers\Controller;
use App\Models\AiAgentLog;
use App\Models\Role;
use App\Models\Store;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;
use Symfony\Component\HttpFoundation\StreamedResponse;

class SuperadminDashboardController extends Controller
{
    public function index(Request $request): View
    {
        $stores = Store::withCount(['users', 'products', 'aiAgentLogs'])
            ->orderBy('id')
            ->get();

        $logsQuery = AiAgentLog::with(['store', 'triggeredBy'])
            ->orderByDesc('created_at')
            ->orderByDesc('id');

        if ($request->filled('store_id')) {
            $logsQuery->where('store_id', $request->integer('store_id'));
        }
        if ($request->filled('workflow_type')) {
            $logsQuery->where('workflow_type', $request->string('workflow_type')->toString());
        }
        if ($request->filled('status')) {
            $logsQuery->where('status', $request->string('status')->toString());
        }

        $logs = $logsQuery->paginate(20)->withQueryString();
        $roles = Role::with('store')->orderBy('id')->get();

        return view('superadmin.dashboard', [
            'superadmin' => $request->attributes->get('superadmin_user'),
            'stores' => $stores,
            'featureCatalog' => Store::FEATURE_CATALOG,
            'logs' => $logs,
            'roles' => $roles,
            'filters' => $request->only(['store_id', 'workflow_type', 'status']),
        ]);
    }

    public function createStore(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'address' => ['nullable', 'string'],
            'default_min_margin_pct' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'default_restock_budget' => ['nullable', 'numeric', 'min:0'],
            'ai_limit_remaining' => ['nullable', 'integer', 'min:0'],
        ]);

        Store::create([
            'name' => $data['name'],
            'address' => $data['address'] ?? null,
            'default_min_margin_pct' => $data['default_min_margin_pct'] ?? 10.00,
            'default_restock_budget' => $data['default_restock_budget'] ?? 0,
            'ai_limit_remaining' => $data['ai_limit_remaining'] ?? 1000000,
            'enabled_features' => array_fill_keys(array_keys(Store::FEATURE_CATALOG), true),
        ]);

        return back()->with('success', 'Client / Store baru berhasil ditambahkan.');
    }

    public function updateStoreFeatures(Request $request, Store $store): RedirectResponse
    {
        $submitted = $request->input('features', []);
        $resolved = [];
        foreach (array_keys(Store::FEATURE_CATALOG) as $key) {
            $resolved[$key] = isset($submitted[$key]) && filter_var($submitted[$key], FILTER_VALIDATE_BOOLEAN);
        }

        $store->update(['enabled_features' => $resolved]);

        return back()->with('success', "Fitur untuk client \"{$store->name}\" berhasil diperbarui.");
    }

    public function updateAiLimit(Request $request, Store $store): RedirectResponse
    {
        $data = $request->validate([
            'ai_limit_remaining' => ['required', 'integer', 'min:0'],
        ]);

        $store->update(['ai_limit_remaining' => $data['ai_limit_remaining']]);

        return back()->with('success', "Kuota token AI untuk \"{$store->name}\" berhasil diperbarui.");
    }

    public function exportAiLogs(Request $request): StreamedResponse
    {
        $logsQuery = AiAgentLog::with(['store', 'triggeredBy'])
            ->orderByDesc('created_at')
            ->orderByDesc('id');

        if ($request->filled('store_id')) {
            $logsQuery->where('store_id', $request->integer('store_id'));
        }
        if ($request->filled('workflow_type')) {
            $logsQuery->where('workflow_type', $request->string('workflow_type')->toString());
        }
        if ($request->filled('status')) {
            $logsQuery->where('status', $request->string('status')->toString());
        }

        $format = strtolower((string) $request->input('format', 'csv'));

        if ($format === 'json') {
            $data = $logsQuery->get();

            return response()->streamDownload(function () use ($data) {
                echo json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
            }, 'otonota-ai-agent-logs.json', ['Content-Type' => 'application/json']);
        }

        $rows = $logsQuery->get();

        return response()->streamDownload(function () use ($rows) {
            $handle = fopen('php://output', 'w');
            fputcsv($handle, [
                'ID',
                'Store',
                'Triggered By',
                'Session ID',
                'Workflow Type',
                'Step',
                'Tool Name',
                'Status',
                'Duration (ms)',
                'Reasoning',
                'Input Payload',
                'Output Payload',
                'Created At',
            ]);

            foreach ($rows as $row) {
                fputcsv($handle, [
                    $row->id,
                    $row->store?->name ?? $row->store_id,
                    $row->triggeredBy?->name ?? 'Scheduler',
                    $row->session_id,
                    $row->workflow_type,
                    $row->step_number,
                    $row->tool_name,
                    $row->status,
                    $row->duration_ms,
                    $row->reasoning_text,
                    json_encode($row->input_payload),
                    json_encode($row->output_payload),
                    $row->created_at?->toIso8601String(),
                ]);
            }

            fclose($handle);
        }, 'otonota-ai-agent-logs.csv', ['Content-Type' => 'text/csv']);
    }
}
