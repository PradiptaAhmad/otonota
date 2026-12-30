<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Superadmin Console — Otonota</title>
    <style>
        *, *::before, *::after { box-sizing: border-box; }
        body {
            margin: 0;
            font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            background: #FAF2E7;
            color: #1E261F;
            line-height: 1.5;
        }
        .topbar {
            background: #FDFAF5;
            color: #1E261F;
            border-bottom: 1px solid #E5DFD3;
            padding: 16px 24px;
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
        }
        .topbar-title { display: flex; align-items: center; gap: 12px; }
        .topbar h1 { margin: 0; font-size: 20px; font-weight: 700; }
        .pill {
            font-size: 12px;
            font-weight: 600;
            background: #E5EFE7;
            color: #1E261F;
            border: 1px solid #E5DFD3;
            padding: 4px 10px;
            border-radius: 999px;
        }
        .btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            min-height: 44px;
            padding: 8px 16px;
            border-radius: 10px;
            border: 1px solid transparent;
            font-size: 14px;
            font-weight: 600;
            cursor: pointer;
            text-decoration: none;
        }
        .btn-primary { background: #9ABD85; color: #1E261F; }
        .btn-primary:hover { background: #7A9F64; }
        .btn-secondary { background: #FAF2E7; color: #1E261F; border-color: #E5DFD3; }
        .btn-secondary:hover { background: #E5EFE7; }
        .btn-danger { background: #FAF2E7; color: #991b1b; border-color: #fecaca; }
        .btn-danger:hover { background: #fee2e2; }
        .container {
            max-width: 1280px;
            margin: 0 auto;
            padding: 24px 16px 48px;
            display: flex;
            flex-direction: column;
            gap: 24px;
        }
        .alert-success {
            background: #ecfdf5;
            border: 1px solid #a7f3d0;
            color: #065f46;
            padding: 12px 16px;
            border-radius: 12px;
            font-weight: 500;
        }
        .alert-error {
            background: #fef2f2;
            border: 1px solid #fecaca;
            color: #991b1b;
            padding: 12px 16px;
            border-radius: 12px;
        }
        .section-card {
            background: #ffffff;
            border: 1px solid #e2e8f0;
            border-radius: 16px;
            padding: 24px;
            box-shadow: 0 1px 3px rgba(15, 23, 42, 0.05);
        }
        .section-header {
            display: flex;
            flex-wrap: wrap;
            justify-content: space-between;
            align-items: center;
            gap: 12px;
            margin-bottom: 20px;
        }
        .section-header h2 { margin: 0; font-size: 18px; }
        .section-header p { margin: 4px 0 0; font-size: 14px; color: #475569; }
        .grid-stores {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
            gap: 16px;
        }
        .store-card {
            border: 1px solid #e2e8f0;
            border-radius: 12px;
            padding: 20px;
            background: #f8fafc;
        }
        .store-meta {
            font-size: 13px;
            color: #475569;
            margin: 4px 0 16px;
        }
        .feature-list {
            display: flex;
            flex-direction: column;
            gap: 8px;
            margin-bottom: 16px;
        }
        .feature-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            background: #ffffff;
            border: 1px solid #e2e8f0;
            border-radius: 8px;
            padding: 10px 12px;
            min-height: 44px;
            font-size: 14px;
        }
        .feature-row input[type="checkbox"] {
            width: 20px;
            height: 20px;
            accent-color: #4f46e5;
            cursor: pointer;
        }
        .inline-form {
            display: flex;
            flex-wrap: wrap;
            gap: 8px;
            align-items: flex-end;
        }
        .field { display: flex; flex-direction: column; gap: 4px; }
        .field label { font-size: 13px; font-weight: 600; color: #334155; }
        .field input, .field select {
            min-height: 44px;
            padding: 8px 12px;
            border: 1px solid #cbd5e1;
            border-radius: 8px;
            font-size: 14px;
            background: #ffffff;
        }
        .table-wrap { overflow-x: auto; }
        table {
            width: 100%;
            border-collapse: collapse;
            font-size: 14px;
        }
        th, td {
            text-align: left;
            padding: 12px 10px;
            border-bottom: 1px solid #e2e8f0;
            vertical-align: top;
        }
        th { font-weight: 700; color: #334155; background: #f8fafc; white-space: nowrap; }
        .status-badge {
            display: inline-block;
            padding: 2px 8px;
            border-radius: 999px;
            font-size: 12px;
            font-weight: 700;
        }
        .status-SUCCESS { background: #dcfce7; color: #166534; }
        .status-ERROR { background: #fee2e2; color: #991b1b; }
        .status-TIMEOUT { background: #fef3c7; color: #92400e; }
        pre {
            margin: 6px 0 0;
            padding: 8px;
            background: #0f172a;
            color: #e2e8f0;
            border-radius: 8px;
            font-size: 12px;
            overflow-x: auto;
            max-width: 360px;
        }
    </style>
</head>
<body>
    <header class="topbar">
        <div class="topbar-title">
            <h1>Otonota Superadmin</h1>
            <span class="pill">{{ $superadmin->name ?? 'otonota' }} (SUPERADMIN)</span>
        </div>
        <form method="POST" action="{{ route('superadmin.logout') }}">
            @csrf
            <button type="submit" class="btn btn-danger">Keluar</button>
        </form>
    </header>

    <main class="container">
        @if (session('success'))
            <div class="alert-success" role="status">{{ session('success') }}</div>
        @endif
        @if ($errors->any())
            <div class="alert-error" role="alert">{{ $errors->first() }}</div>
        @endif

        {{-- 1. Multi-Client Feature Management --}}
        <section class="section-card">
            <div class="section-header">
                <div>
                    <h2>Manajemen Fitur Multi-Client (Stores)</h2>
                    <p>Aktifkan atau nonaktifkan fitur per client tanpa menduplikasi codebase.</p>
                </div>
            </div>

            <form method="POST" action="{{ route('superadmin.stores.create') }}" class="inline-form" style="margin-bottom: 20px;">
                @csrf
                <div class="field">
                    <label for="new_store_name">Nama Client / Toko Baru</label>
                    <input id="new_store_name" name="name" type="text" placeholder="Contoh: Minimarket Sejahtera" required>
                </div>
                <div class="field">
                    <label for="new_store_address">Alamat</label>
                    <input id="new_store_address" name="address" type="text" placeholder="Opsional">
                </div>
                <div class="field">
                    <label for="new_store_limit">Limit Token AI</label>
                    <input id="new_store_limit" name="ai_limit_remaining" type="number" value="1000000" min="0">
                </div>
                <button type="submit" class="btn btn-primary">Tambah Client</button>
            </form>

            @if ($stores->isEmpty())
                <p style="color:#475569;">Belum ada data client/store.</p>
            @else
                <div class="grid-stores">
                    @foreach ($stores as $store)
                        @php $resolved = $store->resolvedFeatures(); @endphp
                        <article class="store-card">
                            <h3 style="margin:0;">{{ $store->name }}</h3>
                            <p class="store-meta">
                                ID #{{ $store->id }} • {{ $store->users_count }} pengguna • {{ $store->products_count }} produk • {{ $store->ai_agent_logs_count }} log AI
                            </p>

                            <form method="POST" action="{{ route('superadmin.stores.ai-limit', $store) }}" class="inline-form" style="margin-bottom: 16px;">
                                @csrf
                                <div class="field" style="flex:1;">
                                    <label for="limit_{{ $store->id }}">Sisa Token AI</label>
                                    <input id="limit_{{ $store->id }}" name="ai_limit_remaining" type="number" min="0" value="{{ $store->ai_limit_remaining }}">
                                </div>
                                <button type="submit" class="btn btn-secondary">Update Limit</button>
                            </form>

                            <form method="POST" action="{{ route('superadmin.stores.features', $store) }}">
                                @csrf
                                <div class="feature-list">
                                    @foreach ($featureCatalog as $key => $label)
                                        <label class="feature-row" for="f_{{ $store->id }}_{{ $key }}">
                                            <span>{{ $label }}</span>
                                            <input
                                                id="f_{{ $store->id }}_{{ $key }}"
                                                type="checkbox"
                                                name="features[{{ $key }}]"
                                                value="1"
                                                {{ !empty($resolved[$key]) ? 'checked' : '' }}
                                            >
                                        </label>
                                    @endforeach
                                </div>
                                <button type="submit" class="btn btn-primary" style="width:100%;">Simpan Fitur Client</button>
                            </form>
                        </article>
                    @endforeach
                </div>
            @endif
        </section>

        {{-- 2. Log Audit Agen AI --}}
        <section class="section-card">
            <div class="section-header">
                <div>
                    <h2>Log Audit Agen AI (Semua Penjual)</h2>
                    <p>Jejak penalaran dan pemanggilan tool ReAct untuk audit dan verifikasi demo.</p>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    <a class="btn btn-secondary" href="{{ route('superadmin.ai-logs.export', array_merge($filters, ['format' => 'csv'])) }}">Export CSV</a>
                    <a class="btn btn-secondary" href="{{ route('superadmin.ai-logs.export', array_merge($filters, ['format' => 'json'])) }}">Export JSON</a>
                </div>
            </div>

            <form method="GET" action="{{ route('superadmin.dashboard') }}" class="inline-form" style="margin-bottom: 16px;">
                <div class="field">
                    <label for="filter_store">Client / Store</label>
                    <select id="filter_store" name="store_id">
                        <option value="">Semua Store</option>
                        @foreach ($stores as $store)
                            <option value="{{ $store->id }}" {{ ($filters['store_id'] ?? '') == $store->id ? 'selected' : '' }}>
                                {{ $store->name }}
                            </option>
                        @endforeach
                    </select>
                </div>
                <div class="field">
                    <label for="filter_wf">Workflow</label>
                    <select id="filter_wf" name="workflow_type">
                        <option value="">Semua Workflow</option>
                        @foreach (['RESTOCK_PLAN', 'RECEIPT_RECONCILE', 'ALT_SUPPLIER'] as $wf)
                            <option value="{{ $wf }}" {{ ($filters['workflow_type'] ?? '') === $wf ? 'selected' : '' }}>{{ $wf }}</option>
                        @endforeach
                    </select>
                </div>
                <div class="field">
                    <label for="filter_status">Status</label>
                    <select id="filter_status" name="status">
                        <option value="">Semua Status</option>
                        @foreach (['SUCCESS', 'ERROR', 'TIMEOUT'] as $st)
                            <option value="{{ $st }}" {{ ($filters['status'] ?? '') === $st ? 'selected' : '' }}>{{ $st }}</option>
                        @endforeach
                    </select>
                </div>
                <button type="submit" class="btn btn-primary">Filter</button>
            </form>

            <div class="table-wrap">
                <table>
                    <thead>
                        <tr>
                            <th>Waktu</th>
                            <th>Store</th>
                            <th>Workflow &amp; Step</th>
                            <th>Tool</th>
                            <th>Status</th>
                            <th>Penalaran &amp; Payload</th>
                        </tr>
                    </thead>
                    <tbody>
                        @forelse ($logs as $log)
                            <tr>
                                <td style="white-space:nowrap;">{{ $log->created_at?->format('Y-m-d H:i:s') }}</td>
                                <td>{{ $log->store?->name ?? '#'.$log->store_id }}</td>
                                <td>
                                    <strong>{{ $log->workflow_type }}</strong><br>
                                    <span style="font-size:12px; color:#475569;">Step {{ $log->step_number }} • {{ $log->duration_ms ?? 0 }} ms</span>
                                </td>
                                <td><code>{{ $log->tool_name ?? '-' }}</code></td>
                                <td><span class="status-badge status-{{ $log->status }}">{{ $log->status }}</span></td>
                                <td>
                                    <div>{{ $log->reasoning_text ?? '-' }}</div>
                                    @if ($log->input_payload || $log->output_payload)
                                        <details style="margin-top:6px;">
                                            <summary style="cursor:pointer; font-size:12px; color:#4338ca;">Lihat Payload</summary>
                                            <pre>{{ json_encode(['input' => $log->input_payload, 'output' => $log->output_payload], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE) }}</pre>
                                        </details>
                                    @endif
                                </td>
                            </tr>
                        @empty
                            <tr>
                                <td colspan="6" style="text-align:center; color:#475569;">Belum ada log agen AI yang tercatat.</td>
                            </tr>
                        @endforelse
                    </tbody>
                </table>
            </div>
        </section>

        {{-- 3. Daftar Roles --}}
        <section class="section-card">
            <div class="section-header">
                <div>
                    <h2>Daftar Roles &amp; Permissions</h2>
                    <p>Role sistem dan role per client yang tersimpan di tabel <code>roles</code>.</p>
                </div>
            </div>
            <div class="table-wrap">
                <table>
                    <thead>
                        <tr>
                            <th>ID</th>
                            <th>Store</th>
                            <th>Nama</th>
                            <th>Slug</th>
                            <th>System</th>
                            <th>Permissions</th>
                        </tr>
                    </thead>
                    <tbody>
                        @forelse ($roles as $role)
                            <tr>
                                <td>{{ $role->id }}</td>
                                <td>{{ $role->store?->name ?? 'Global Default' }}</td>
                                <td>{{ $role->name }}</td>
                                <td><code>{{ $role->slug }}</code></td>
                                <td>{{ $role->is_system ? 'Ya' : 'Tidak' }}</td>
                                <td><code>{{ json_encode($role->permissions) }}</code></td>
                            </tr>
                        @empty
                            <tr>
                                <td colspan="6" style="text-align:center; color:#475569;">Belum ada data role.</td>
                            </tr>
                        @endforelse
                    </tbody>
                </table>
            </div>
        </section>
    </main>
</body>
</html>
