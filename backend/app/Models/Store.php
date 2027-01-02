<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Store extends Model
{
    /**
     * Master feature flags yang dapat diaktifkan/dinonaktifkan per client (store) oleh Superadmin.
     */
    public const FEATURE_CATALOG = [
        'pos' => 'POS Ringan & Kasir',
        'inventory_fefo' => 'Inventaris & Peringatan FEFO',
        'restock_agent' => 'Agen Perencana Restock & Split-PO',
        'goods_receipt' => 'Terima Barang & Ekstraksi Nota AI',
        'shortage_resolution' => 'Penanganan Barang Kurang (3 Opsi)',
        'margin_protection' => 'Proteksi Margin & Moving Average HPP',
        'export_documents' => 'Export Dokumen (POS, PO, Berita Acara, FEFO)',
    ];

    protected $fillable = [
        'name',
        'address',
        'default_min_margin_pct',
        'default_restock_budget',
        'ai_limit_remaining',
        'enabled_features',
        'admin_disabled_features',
    ];

    protected $casts = [
        'default_min_margin_pct' => 'decimal:2',
        'default_restock_budget' => 'decimal:2',
        'ai_limit_remaining' => 'integer',
        'enabled_features' => 'array',
        'admin_disabled_features' => 'array',
    ];

    /**
     * Fitur yang diizinkan oleh Superadmin untuk client/store ini.
     */
    public function superadminFeatures(): array
    {
        $defaults = array_fill_keys(array_keys(self::FEATURE_CATALOG), true);
        if (! is_array($this->enabled_features)) {
            return $defaults;
        }

        return array_merge($defaults, $this->enabled_features);
    }

    /**
     * Fitur efektif untuk store ini (harus aktif di Superadmin DAN tidak dinonaktifkan oleh Admin UMKM).
     */
    public function resolvedFeatures(): array
    {
        $superadminAllowed = $this->superadminFeatures();
        $disabledByAdmin = is_array($this->admin_disabled_features) ? $this->admin_disabled_features : [];

        $effective = [];
        foreach ($superadminAllowed as $key => $allowed) {
            $effective[$key] = (bool) $allowed && ! in_array($key, $disabledByAdmin, true);
        }

        return $effective;
    }

    public function hasFeature(string $feature): bool
    {
        $features = $this->resolvedFeatures();

        return (bool) ($features[$feature] ?? false);
    }

    public function users(): HasMany
    {
        return $this->hasMany(User::class);
    }

    public function roles(): HasMany
    {
        return $this->hasMany(Role::class);
    }

    public function products(): HasMany
    {
        return $this->hasMany(Product::class);
    }

    public function suppliers(): HasMany
    {
        return $this->hasMany(Supplier::class);
    }

    public function aiAgentLogs(): HasMany
    {
        return $this->hasMany(AiAgentLog::class);
    }
}
