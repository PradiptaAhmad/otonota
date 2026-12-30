<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // 0. usersrole
        Schema::create('usersrole', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('nama', 64)->unique();
            $table->text('grants')->default('pos');
            $table->timestamps();
        });

        // 1. pengguna
        Schema::create('pengguna', function (Blueprint $table) {
            $table->id();
            $table->foreignUuid('usersrole_id')->nullable()->constrained('usersrole')->nullOnDelete();
            $table->string('nama');
            $table->string('email')->unique();
            $table->string('password');
            $table->string('no_wa', 30)->nullable();
            $table->enum('peran', ['pemilik', 'kasir', 'gudang'])->default('kasir');
            $table->string('api_token', 80)->nullable()->unique();
            $table->boolean('aktif')->default(true);
            $table->timestamps();
        });

        // 2. produk
        Schema::create('produk', function (Blueprint $table) {
            $table->id();
            $table->string('kode_barcode', 64)->unique();
            $table->string('nama');
            $table->enum('kategori', ['frozen', 'bahan_dapur', 'sembako', 'minuman', 'lainnya'])->default('bahan_dapur');
            $table->string('satuan', 32)->default('pcs');
            $table->string('gambar_url')->nullable();
            $table->decimal('harga_jual', 14, 2);
            $table->decimal('hpp_rata_rata', 14, 2)->default(0);
            $table->decimal('margin_minimum_persen', 5, 2)->default(15.00);
            $table->integer('stok_minimum')->default(10);
            $table->decimal('kecepatan_jual_harian', 8, 2)->default(1.00);
            $table->boolean('perlu_batch_ed')->default(true);
            $table->boolean('aktif')->default(true);
            $table->timestamps();
        });

        // 3. pemasok
        Schema::create('pemasok', function (Blueprint $table) {
            $table->id();
            $table->string('kode_pemasok', 32)->unique();
            $table->string('nama');
            $table->string('no_wa', 30);
            $table->string('email')->nullable();
            $table->text('alamat')->nullable();
            $table->decimal('ongkos_kirim_default', 12, 2)->default(0);
            $table->integer('lead_time_hari')->default(1);
            $table->string('api_endpoint')->nullable();
            $table->boolean('aktif')->default(true);
            $table->timestamps();
        });

        // 4. produk_pemasok
        Schema::create('produk_pemasok', function (Blueprint $table) {
            $table->id();
            $table->foreignId('produk_id')->constrained('produk')->cascadeOnDelete();
            $table->foreignId('pemasok_id')->constrained('pemasok')->cascadeOnDelete();
            $table->decimal('harga_beli', 14, 2);
            $table->integer('moq')->default(1);
            $table->decimal('ongkos_kirim', 12, 2)->default(0);
            $table->integer('prioritas')->default(1);
            $table->timestamps();

            $table->unique(['produk_id', 'pemasok_id']);
        });

        // 5. batch_stok
        Schema::create('batch_stok', function (Blueprint $table) {
            $table->id();
            $table->foreignId('produk_id')->constrained('produk')->cascadeOnDelete();
            $table->string('kode_batch', 64);
            $table->integer('jumlah_awal');
            $table->integer('jumlah_sisa');
            $table->decimal('harga_beli_satuan', 14, 2);
            $table->date('tanggal_kadaluwarsa')->nullable()->index();
            $table->timestamp('tanggal_masuk')->useCurrent();
            $table->timestamps();
        });

        // 6. mutasi_stok
        Schema::create('mutasi_stok', function (Blueprint $table) {
            $table->id();
            $table->foreignId('produk_id')->constrained('produk')->cascadeOnDelete();
            $table->foreignId('batch_stok_id')->nullable()->constrained('batch_stok')->nullOnDelete();
            $table->enum('jenis_mutasi', ['keluar_pos', 'masuk_po', 'penyesuaian', 'rusak_ed']);
            $table->integer('jumlah');
            $table->integer('stok_sebelum');
            $table->integer('stok_sesudah');
            $table->string('referensi_tipe', 64)->nullable();
            $table->unsignedBigInteger('referensi_id')->nullable();
            $table->text('catatan')->nullable();
            $table->timestamps();
        });

        // 7. transaksi_penjualan
        Schema::create('transaksi_penjualan', function (Blueprint $table) {
            $table->id();
            $table->foreignId('pengguna_id')->constrained('pengguna');
            $table->string('kode_transaksi', 64)->unique();
            $table->integer('total_item');
            $table->decimal('subtotal', 14, 2);
            $table->decimal('diskon', 14, 2)->default(0);
            $table->decimal('biaya_admin', 14, 2)->default(0);
            $table->decimal('total_bayar', 14, 2);
            $table->decimal('uang_diterima', 14, 2)->default(0);
            $table->decimal('kembalian', 14, 2)->default(0);
            $table->enum('metode_bayar', ['tunai', 'qris'])->default('tunai');
            $table->string('status_pembayaran', 32)->default('paid');
            $table->string('midtrans_transaction_id', 100)->nullable();
            $table->text('qris_url')->nullable();
            $table->text('qris_string')->nullable();
            $table->string('no_wa_pelanggan', 30)->nullable();
            $table->timestamp('waktu_transaksi')->useCurrent();
            $table->timestamps();
        });

        // 8. item_penjualan
        Schema::create('item_penjualan', function (Blueprint $table) {
            $table->id();
            $table->foreignId('transaksi_penjualan_id')->constrained('transaksi_penjualan')->cascadeOnDelete();
            $table->foreignId('produk_id')->constrained('produk');
            $table->foreignId('batch_stok_id')->nullable()->constrained('batch_stok')->nullOnDelete();
            $table->integer('jumlah');
            $table->decimal('harga_satuan', 14, 2);
            $table->decimal('hpp_satuan', 14, 2);
            $table->decimal('subtotal', 14, 2);
            $table->timestamps();
        });

        // 9. rekomendasi_harga
        Schema::create('rekomendasi_harga', function (Blueprint $table) {
            $table->id();
            $table->foreignId('produk_id')->constrained('produk')->cascadeOnDelete();
            $table->decimal('hpp_lama', 14, 2);
            $table->decimal('hpp_baru', 14, 2);
            $table->decimal('harga_jual_lama', 14, 2);
            $table->decimal('margin_saat_ini_persen', 6, 2);
            $table->decimal('margin_minimum_persen', 6, 2);
            $table->decimal('harga_jual_disarankan', 14, 2);
            $table->enum('status', ['PENDING_APPROVAL', 'APPROVED', 'REJECTED'])->default('PENDING_APPROVAL');
            $table->foreignId('disetujui_oleh')->nullable()->constrained('pengguna')->nullOnDelete();
            $table->timestamp('disetujui_pada')->nullable();
            $table->timestamps();
        });

        // 10. rencana_restock
        Schema::create('rencana_restock', function (Blueprint $table) {
            $table->id();
            $table->foreignId('pengguna_id')->constrained('pengguna');
            $table->string('kode_rencana', 64)->unique();
            $table->decimal('anggaran_maksimal', 14, 2);
            $table->decimal('total_estimasi', 14, 2)->default(0);
            $table->text('instruksi_tambahan')->nullable();
            $table->jsonb('log_agen_ai')->nullable();
            $table->enum('status', ['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'REVISION', 'COMPLETED'])->default('PENDING_APPROVAL');
            $table->timestamps();
        });

        // 11. pesanan_pembelian
        Schema::create('pesanan_pembelian', function (Blueprint $table) {
            $table->id();
            $table->foreignId('rencana_restock_id')->nullable()->constrained('rencana_restock')->nullOnDelete();
            $table->foreignId('pemasok_id')->constrained('pemasok');
            $table->foreignId('pengguna_id')->constrained('pengguna');
            $table->string('kode_po', 64)->unique();
            $table->decimal('total_barang', 14, 2)->default(0);
            $table->decimal('ongkos_kirim', 12, 2)->default(0);
            $table->decimal('total_biaya', 14, 2)->default(0);
            $table->enum('status', [
                'PENDING_APPROVAL',
                'APPROVED',
                'SENT_TO_SUPPLIER',
                'PARTIAL_RECEIVED',
                'BACKORDER',
                'COMPLETED',
                'CANCELLED',
            ])->default('PENDING_APPROVAL');
            $table->timestamp('disetujui_pada')->nullable();
            $table->timestamp('dikirim_wa_pada')->nullable();
            $table->text('catatan')->nullable();
            $table->timestamps();
        });

        // 12. item_po
        Schema::create('item_po', function (Blueprint $table) {
            $table->id();
            $table->foreignId('pesanan_pembelian_id')->constrained('pesanan_pembelian')->cascadeOnDelete();
            $table->foreignId('produk_pemasok_id')->nullable()->constrained('produk_pemasok')->nullOnDelete();
            $table->foreignId('produk_id')->constrained('produk');
            $table->integer('jumlah_dipesan');
            $table->integer('jumlah_diterima')->default(0);
            $table->decimal('harga_satuan_po', 14, 2);
            $table->decimal('subtotal', 14, 2);
            $table->timestamps();
        });

        // 13. penerimaan_barang
        Schema::create('penerimaan_barang', function (Blueprint $table) {
            $table->id();
            $table->foreignId('pesanan_pembelian_id')->constrained('pesanan_pembelian')->cascadeOnDelete();
            $table->foreignId('pengguna_id')->constrained('pengguna');
            $table->string('kode_penerimaan', 64)->unique();
            $table->string('foto_nota_path')->nullable();
            $table->jsonb('hasil_ekstraksi_ai')->nullable();
            $table->enum('status_rekonsiliasi', ['MATCHED', 'DISCREPANCY', 'RESOLVED'])->default('MATCHED');
            $table->enum('opsi_barang_kurang', ['PARTIAL_CLOSE', 'BACKORDER', 'FIND_BACKUP_SUPPLIER'])->nullable();
            $table->text('catatan')->nullable();
            $table->timestamp('waktu_terima')->useCurrent();
            $table->timestamps();
        });

        // 14. item_penerimaan
        Schema::create('item_penerimaan', function (Blueprint $table) {
            $table->id();
            $table->foreignId('penerimaan_barang_id')->constrained('penerimaan_barang')->cascadeOnDelete();
            $table->foreignId('item_po_id')->nullable()->constrained('item_po')->nullOnDelete();
            $table->foreignId('produk_id')->constrained('produk');
            $table->integer('jumlah_po');
            $table->integer('jumlah_fisik_nota');
            $table->decimal('harga_po', 14, 2);
            $table->decimal('harga_nota', 14, 2);
            $table->date('tanggal_kadaluwarsa')->nullable();
            $table->integer('selisih_qty')->default(0);
            $table->decimal('selisih_harga', 14, 2)->default(0);
            $table->enum('status_item', ['MATCH', 'QTY_SHORT', 'PRICE_DIFF', 'BOTH_DIFF'])->default('MATCH');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('item_penerimaan');
        Schema::dropIfExists('penerimaan_barang');
        Schema::dropIfExists('item_po');
        Schema::dropIfExists('pesanan_pembelian');
        Schema::dropIfExists('rencana_restock');
        Schema::dropIfExists('rekomendasi_harga');
        Schema::dropIfExists('item_penjualan');
        Schema::dropIfExists('transaksi_penjualan');
        Schema::dropIfExists('mutasi_stok');
        Schema::dropIfExists('batch_stok');
        Schema::dropIfExists('produk_pemasok');
        Schema::dropIfExists('pemasok');
        Schema::dropIfExists('produk');
        Schema::dropIfExists('pengguna');
        Schema::dropIfExists('usersrole');
    }
};
