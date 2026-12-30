# Otonota

**Otomasi Restock Multi-Supplier dan Audit Nota Berbasis Agen AI untuk Minimarket Mandiri**

Dikembangkan oleh **Tim Bismillah 77** — Universitas Pembangunan Nasional "Veteran" Jawa Timur, Surabaya.

---

## Ringkasan Proyek

Otonota menggabungkan POS berbasis **FEFO (*First Expired, First Out*)** dan **HPP rata-rata bergerak** dengan **agen AI (ReAct)** untuk menyusun draf **Split-PO** multi-supplier dan merekonsiliasi foto nota secara otomatis. Seluruh keputusan berdampak finansial menerapkan prinsip ***human-in-the-loop*** (persetujuan PO, resolusi barang kurang, dan perubahan harga jual tetap wajib disetujui pemilik).

### 5 Modul Utama (PRD)
1. **POS & Manajemen Inventaris (FEFO & HPP):** Pemotongan stok otomatis dari *batch* kedaluwarsa terdekat, perhitungan HPP rata-rata bergerak, serta peringatan kedaluwarsa minimal H-30.
2. **Perencanaan Restock & Optimasi Split-PO:** Analisis *velocity* penjualan dan kuotasi pemasok (harga, MOQ, ongkos kirim) untuk menyusun draf Split-PO termurah sesuai batas anggaran (`PENDING_APPROVAL`).
3. **Rekonsiliasi Foto Nota:** Ekstraksi item, jumlah, dan harga dari foto nota pemasok lalu pencocokan otomatis terhadap PO aktif (`MATCH`, `SHORTAGE`, `OVERAGE`, `PRICE_MISMATCH`).
4. **Penanganan Barang Kurang (*Shortage Resolution*):** 3 opsi tindakan 1-klik untuk pemilik (terima parsial & tutup PO, *backorder*, atau cari pemasok cadangan).
5. **Proteksi Margin:** Deteksi otomatis saat HPP baru menurunkan margin di bawah batas minimum toko beserta rekomendasi harga jual baru.

---

## Struktur Repositori & Arsitektur

```text
otonota/
├── backend/              # Core Backend — PHP 8.3+ / Laravel 13
├── frontend/             # Web Frontend (Dashboard Pemilik) — React 19 / TypeScript / Vite 8
├── mobile/               # Mobile App (Kasir & Gudang) — Flutter / Dart 3.14+
├── docs/                 # Dokumen spesifikasi & PRD
├── docker-compose.yml    # Konfigurasi kontainer (placeholder)
└── README.md
```

### Status Komponen Saat Ini

| Komponen | Direktori | Stack Terpasang Saat Ini | Target / Rencana PRD |
| :--- | :--- | :--- | :--- |
| **Core Backend** | `backend/` | PHP `^8.3`, Laravel `^13.17`, SQLite (default `.env.example`) | Auth & RBAC (`OWNER`/`STAFF`), data master, transaksi POS, alur persetujuan PO, PostgreSQL (14 tabel) |
| **Web Frontend** | `frontend/` | React `^19.3.1`, TypeScript `~6.0.3`, Vite `^8.4.5` | Dashboard pemilik (Tailwind CSS): stok, peringatan FEFO, proteksi margin, persetujuan Split-PO, resolusi barang kurang |
| **Mobile App** | `mobile/` | Flutter (Dart SDK `^3.14.4`), `material_ui: ^1.1.0` | Aplikasi kasir & gudang (`Bloc`, `Freezed`, DI): POS, scan barcode, input *batch*/kedaluwarsa, foto & konfirmasi nota |
| **AI & Compute Service** | *(belum di-scaffold)* | — | Layanan **Go**: HPP *moving average*, optimasi Split-PO, *cron* FEFO, orkestrator agen AI (ReAct + 5 *tool*) |
| **Basis Data & Pemasok** | *(belum di-scaffold)* | — | PostgreSQL (14 tabel relasional) & API Pemasok / Simulator Multi-Supplier + fallback katalog lokal |

---

## Persiapan & Menjalankan Komponen

> Panduan struktur kode dan pemeriksaan frontend tersedia di [frontend/README.md](frontend/README.md).

### 1. Backend (`backend/`)

**Prasyarat:** PHP `>= 8.3`, Composer, Ekstensi PHP standar Laravel.

```bash
cd backend
composer run setup
```

Perintah `composer run setup` akan menjalankan `composer install`, menyalin `.env.example` ke `.env`, membuat `APP_KEY`, menjalankan migrasi database (`sqlite` secara default), serta membangun aset Vite.

Menjalankan server pengembangan dan pengujian:

```bash
# Menjalankan dev server
composer run dev
# atau: php artisan serve

# Menjalankan test suite
composer run test
```

### 2. Frontend Web (`frontend/`)

**Prasyarat:** Node.js 24 atau 26 dan npm.

```bash
cd frontend
npm install
npm run dev
```

Skrip lain yang tersedia:

```bash
npm run typecheck # Periksa tipe TypeScript
npm test          # Uji akses halaman dan perhitungan pembayaran POS
npm run build     # Type-check (tsc -b) dan build produksi (vite build)
npm run lint      # Jalankan Oxlint
npm run preview # Pratinjau hasil build
```

### 3. Aplikasi Mobile (`mobile/`)

**Prasyarat:** Flutter SDK (Dart `^3.14.4`) beserta toolchain platform target (Android Studio / Xcode / Desktop).

```bash
cd mobile
flutter pub get
flutter run
```

Menjalankan analisis statis & test:

```bash
flutter analyze
flutter test
```

---

## Pembagian Peran & Agen AI (Ringkasan PRD)

- **Pemilik (Web):** Menetapkan batas anggaran restock & minimum margin, meninjau/menyetujui draf Split-PO, memilih opsi penanganan barang kurang, serta menyetujui perubahan harga jual.
- **Staf Kasir & Gudang (Mobile):** Transaksi POS & scan barcode (pemotongan batch FEFO otomatis), pencatatan tanggal kedaluwarsa saat barang masuk, serta pengambilan foto & verifikasi fisik nota.
- **Agen AI (Go Service, pola ReAct):** Menjalankan 5 *tool* terstruktur (`get_low_stock_and_velocity`, `fetch_supplier_quotes`, `optimize_split_po`, `create_draft_po`, `extract_and_reconcile_receipt`) tanpa akses langsung untuk mengirim PO atau mengubah harga jual secara sepihak.

---

## Tim Pengembang (Tim Bismillah 77)

- Rizkyan Dwi Fahrizah
- Akmal Ramadhan Ranjita Wirasena
- Ahmad Pradipta
- A. Ravi Rajab
