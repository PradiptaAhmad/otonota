// Kolom respons Laravel yang digunakan oleh frontend.
export interface Role {
  id: string;
  nama: string;
  grants: string | null;
}

export interface Pengguna {
  id: number;
  nama: string;
  email: string;
  no_wa: string | null;
  peran: 'pemilik' | 'gudang' | 'kasir';
  role: Role | null;
  aktif: boolean;
}

export interface LoginResponse {
  token: string;
  user: Pengguna;
  role: string;
}

export interface PegawaiData {
  pegawai: Pengguna[];
  roles: Role[];
  available_permissions: { key: string; label: string }[];
}

export interface Produk {
  id: number;
  kode_barcode: string;
  nama: string;
  kategori: 'frozen' | 'bahan_dapur' | 'sembako' | 'minuman' | 'lainnya';
  satuan: string;
  harga_jual: number;
  gambar_url: string | null;
  total_stok: number;
  stok_menipis: boolean;
  nearest_ed: string | null;
}

export interface KandidatRestock {
  produk_id: number;
  nama: string;
  stok: number;
  terjual_7_hari: number;
  estimasi_habis_hari: number;
  rekomendasi_qty: number;
  pemasok_utama: string | null;
}

export interface AnalisisMingguan {
  recap_analisis: string;
  perkiraan_penjualan: string;
  kendala: string;
  kandidat_restock: KandidatRestock[];
}

export interface Transaksi {
  id: number;
  kode_transaksi: string;
  waktu_transaksi: string;
  pengguna?: { nama: string } | null;
  total_item: number;
  subtotal: number;
  diskon: number;
  biaya_admin: number;
  total_bayar: number;
  uang_diterima: number;
  kembalian: number;
  metode_bayar: 'tunai' | 'qris';
  status_pembayaran: string;
  qris_url: string | null;
}

export interface Nota extends Transaksi {
  items: {
    produk: { nama: string } | null;
    jumlah: number;
    harga_satuan: number;
    subtotal: number;
  }[];
}

export interface CheckoutResponse {
  data: Nota;
  midtrans: {
    ok: boolean;
    qr_url?: string | null;
    raw?: { status_message?: string };
    message?: string;
  } | null;
  fefo_logs: {
    produk: string;
    potongan_batch: {
      kode_batch: string;
      jumlah: number;
      tanggal_kadaluwarsa: string | null;
    }[];
  }[];
  supplier_alerts: { produk: string; pemasok: string; no_wa: string }[];
}

export interface DashboardData {
  ringkasan: {
    omzet_hari_ini: number;
    transaksi_hari_ini: number;
    total_produk: number;
    stok_menipis: number;
    fefo_alert_count: number;
    po_menunggu_approval: number;
    selisih_nota_pending: number;
    margin_alert_pending: number;
  };
  fefo_alerts: {
    batch_id: number;
    produk_nama: string | null;
    kode_batch: string;
    jumlah_sisa: number;
    tanggal_kadaluwarsa: string;
    sisa_hari: number;
  }[];
  transaksi_terbaru: Transaksi[];
}

export interface Pemasok {
  id: number;
  nama: string;
  no_wa: string | null;
}

export interface ItemPo {
  id: number;
  produk: { nama: string } | null;
  jumlah_dipesan: number;
  harga_satuan_po: number;
  subtotal: number;
}

export interface PesananPembelian {
  id: number;
  kode_po: string;
  pemasok: Pemasok | null;
  status: 'PENDING_APPROVAL' | 'APPROVED' | 'SENT_TO_SUPPLIER' | 'PARTIAL_RECEIVED'
    | 'BACKORDER' | 'COMPLETED' | 'CANCELLED';
  items: ItemPo[];
  total_barang: number;
  ongkos_kirim: number;
  total_biaya: number;
}

export interface RestockData {
  rencana_restock: {
    kode_rencana: string;
    log_agen_ai: { step: number; tool: string; thought: string; observation: string }[] | null;
  }[];
  pesanan_pembelian: PesananPembelian[];
}

export type OpsiSelisih = 'PARTIAL_CLOSE' | 'BACKORDER' | 'FIND_BACKUP_SUPPLIER';

export interface PenawaranCadangan {
  id: number;
  produk: { nama: string } | null;
  pemasok: Pemasok | null;
  moq: number;
  harga_beli: number;
}

export interface PenerimaanData {
  incoming_po: PesananPembelian[];
  penerimaan: {
    id: number;
    kode_penerimaan: string;
    pesanan_pembelian: Pick<PesananPembelian, 'kode_po' | 'pemasok'> | null;
    status_rekonsiliasi: 'MATCHED' | 'DISCREPANCY' | 'RESOLVED';
    opsi_barang_kurang: OpsiSelisih | null;
    hasil_ekstraksi_ai: { wa_discrepancy_alert?: WaResult } | null;
    items: {
      id: number;
      produk: { nama: string } | null;
      jumlah_po: number;
      jumlah_fisik_nota: number;
      harga_nota: number;
      status_item: 'MATCH' | 'QTY_SHORT' | 'PRICE_DIFF' | 'BOTH_DIFF';
    }[];
  }[];
}

export interface RekomendasiHarga {
  id: number;
  produk: { nama: string } | null;
  hpp_lama: number;
  hpp_baru: number;
  margin_saat_ini_persen: number;
  margin_minimum_persen: number;
  harga_jual_lama: number;
  harga_jual_disarankan: number;
  status: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
}

export interface WaResult {
  ok: boolean;
  error?: string;
  to?: string;
}

export interface MessageResponse {
  message: string;
}
