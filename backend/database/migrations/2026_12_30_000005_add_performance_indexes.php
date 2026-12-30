<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('transaksi_penjualan', function (Blueprint $table) {
            $table->index('waktu_transaksi', 'tp_waktu_idx');
        });

        Schema::table('batch_stok', function (Blueprint $table) {
            $table->index(['produk_id', 'jumlah_sisa', 'tanggal_kadaluwarsa'], 'bs_prod_sisa_ed_idx');
        });

        Schema::table('pesanan_pembelian', function (Blueprint $table) {
            $table->index(['status', 'created_at'], 'pp_status_created_idx');
        });

        Schema::table('penerimaan_barang', function (Blueprint $table) {
            $table->index(['status_rekonsiliasi', 'waktu_terima'], 'pb_status_waktu_idx');
        });

        Schema::table('rekomendasi_harga', function (Blueprint $table) {
            $table->index(['status', 'created_at'], 'rh_status_created_idx');
        });

        Schema::table('users', function (Blueprint $table) {
            $table->index(['store_id', 'role', 'is_active'], 'users_store_role_active_idx');
        });
    }

    public function down(): void
    {
        Schema::table('transaksi_penjualan', fn (Blueprint $t) => $t->dropIndex('tp_waktu_idx'));
        Schema::table('batch_stok', fn (Blueprint $t) => $t->dropIndex('bs_prod_sisa_ed_idx'));
        Schema::table('pesanan_pembelian', fn (Blueprint $t) => $t->dropIndex('pp_status_created_idx'));
        Schema::table('penerimaan_barang', fn (Blueprint $t) => $t->dropIndex('pb_status_waktu_idx'));
        Schema::table('rekomendasi_harga', fn (Blueprint $t) => $t->dropIndex('rh_status_created_idx'));
        Schema::table('users', fn (Blueprint $t) => $t->dropIndex('users_store_role_active_idx'));
    }
};
