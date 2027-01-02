// Kolom respons Laravel yang digunakan oleh frontend.
export interface Role {
  id: string;
  nama: string;
  grants: string | null;
  created_at?: string;
  updated_at?: string;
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
  hpp_rata_rata?: number;
  margin_minimum_persen?: number | null;
  pemasok?: {
    id: number;
    pemasok_id: number;
    harga_beli: number;
    moq: number;
    ongkos_kirim: number;
    pemasok?: Pemasok | null;
    sumber?: 'API' | 'LOCAL_CATALOG';
    updated_at?: string;
  }[];
  total_stok: number;
  stok_menipis: boolean;
  kecepatan_jual_harian: number;
  stok_minimum: number;
  batches: {
    id: number;
    kode_batch: string;
    jumlah_awal?: number;
    kode_po?: string | null;
    jumlah_sisa: number;
    tanggal_kadaluwarsa: string | null;
  }[];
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
  items?: ItemPenjualan[];
}

export interface ItemPenjualan {
  hpp_satuan?: number | null;
  batch_stok?: { id: number; kode_batch: string; tanggal_kadaluwarsa: string | null } | null;
  id: number;
  produk: { nama: string } | null;
  jumlah: number;
  harga_satuan: number;
  subtotal: number;
}

export interface Nota extends Transaksi {
  items: ItemPenjualan[];
}

export interface CheckoutResponse {
  data: Nota;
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
  ongkos_kirim_default?: number;
  api_endpoint?: string | null;
  is_api_enabled?: boolean;
  aktif?: boolean;
  id: number;
  nama: string;
  no_wa: string | null;
}

export interface ItemPo {
  produk_pemasok_id?: number;
  moq?: number;
  id: number;
  produk: { nama: string } | null;
  jumlah_dipesan: number;
  harga_satuan_po: number;
  subtotal: number;
}

export interface PesananPembelian {
  id: number;
  kode_po: string;
  rencana_restock?: { kode_rencana: string } | null;
  disetujui_pada?: string | null;
  dikirim_wa_pada?: string | null;
  approved_by?: number | null;
  wa_draft?: string;
  pemasok: Pemasok | null;
  status:
    | 'PENDING_APPROVAL'
    | 'APPROVED'
    | 'SENT_TO_SUPPLIER'
    | 'PARTIAL_RECEIVED'
    | 'BACKORDER'
    | 'COMPLETED'
    | 'CANCELLED';
  items: ItemPo[];
  total_barang: number;
  ongkos_kirim: number;
  total_biaya: number;
}

export interface RestockData {
  rencana_restock: {
    kode_rencana: string;
    anggaran_maksimal?: number;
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
    pengguna?: { nama: string } | null;
    foto_nota_path?: string | null;
    receipt_image_url?: string | null;
    waktu_terima?: string;
    confidence?: number;
    session_id?: string;
    resolved_by?: number | null;
    resolved_at?: string | null;
    pesanan_pembelian: Pick<PesananPembelian, 'kode_po' | 'pemasok'> | null;
    status_rekonsiliasi: 'MATCHED' | 'DISCREPANCY' | 'RESOLVED';
    opsi_barang_kurang: OpsiSelisih | null;
    hasil_ekstraksi_ai: { wa_discrepancy_alert?: WaResult } | null;
    items: {
      id: number;
      produk: { nama: string } | null;
      jumlah_po: number;
      jumlah_fisik_nota: number;
      harga_po?: number;
      harga_nota: number;
      status_item: 'MATCH' | 'QTY_SHORT' | 'PRICE_DIFF' | 'BOTH_DIFF';
    }[];
  }[];
}

export interface RekomendasiHarga {
  produk_id?: number;
  disetujui_oleh?: number | null;
  disetujui_pada?: string | null;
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
