# Product Requirements Document (PRD) — Sementara

**Nama Proyek:** Otomasi Restock Multi-Supplier dan Audit Nota Berbasis Agen AI untuk Minimarket Mandiri  
**Tim Pengembang:** Tim Bismillah 77 — Universitas Pembangunan Nasional "Veteran" Jawa Timur, Surabaya  
**Status Dokumen:** Draf Sementara (v0.2 — Diperbarui dengan Keputusan Arsitektur Full Laravel + Octane, MySQL 8, & RBAC)  
**Tanggal Disusun:** 26 Desember 2026 *(Diperbarui: 30 Desember 2026)*  
**Sumber Acuan:** Proposal *Otomasi Restock Multi-Supplier dan Audit Nota Berbasis Agen AI untuk Minimarket Mandiri* (22 Desember 2026) & Keputusan Desain Backend Tim (29–30 Desember 2026)

> **Catatan Konvensi Dokumen:**  
> - Bagian tanpa label berasal langsung dari proposal tim atau keputusan teknis final tim.  
> - Bagian bertanda **`[USULAN]`** merupakan draf rekomendasi teknis untuk melengkapi bagian proposal yang belum dirinci atau belum terbaca, agar tim dapat langsung meninjau dan mengoreksinya.  
> - Bagian bertanda **`[TBD]`** memerlukan keputusan atau pengisian langsung dari anggota tim.

## 1. Ringkasan Eksekutif & Latar Belakang Masalah

Usaha retail menengah—khususnya toko kelontong modern dan minimarket mandiri—umumnya masih mengandalkan pencatatan manual atau aplikasi kasir (*Point of Sale* / POS) yang pasif. Kondisi ini menimbulkan empat masalah operasional utama:

1. **Kehabisan barang laku (*stockout*):** Pengadaan stok tidak memperhitungkan kecepatan jual (*velocity*) sehingga toko kehilangan potensi omzet.
2. **Barang tidak bergerak atau kedaluwarsa:** Tanggal kedaluwarsa tidak dilacak per kiriman (*batch*), sehingga stok lama tertimbun dan berisiko kedaluwarsa.
3. **Kesalahan Harga Pokok Penjualan (HPP):** HPP tidak dihitung ulang ketika harga beli dari pemasok naik, sehingga margin keuntungan tergerus tanpa disadari pemilik.
4. **Selisih stok dan nota:** Nota pemasok tidak dicocokkan dengan *Purchase Order* (PO) aktif, sehingga kekurangan barang atau selisih harga lolos dari pengawasan.

### Tujuan Produk
Membangun sistem operasional retail terintegrasi yang menggabungkan POS berbasis **FEFO** (*First Expired, First Out*) dan **HPP rata-rata bergerak** dengan **agen AI** untuk menyusun draf **Split-PO** multi-supplier dan merekonsiliasi foto nota secara otomatis, sambil menjaga prinsip ***human-in-the-loop*** di mana seluruh keputusan berdampak finansial tetap berada di tangan pemilik.

### Ruang Lingkup & Batasan
- **Segmen sasaran:** Minimarket mandiri atau toko kelontong modern, mulai dari satu gerai hingga beberapa gerai kecil.
- **Sumber kuotasi tahap awal:** Diperoleh dari API pemasok yang tersedia atau melalui simulator API multi-supplier, dengan katalog harga lokal sebagai cadangan apabila pemasok tidak memiliki API.
- **Gerbang persetujuan wajib:** Pengiriman PO, pemilihan tindakan atas barang kurang, dan perubahan harga jual **wajib** disetujui pemilik (atau role yang memiliki hak `approve`).
- **Di luar ruang lingkup fase awal (pascakompetisi):** Integrasi luas ke distributor lokal nyata, transfer stok antargerai, dan laporan laba rugi otomatis.
- **Bukti pendukung lapangan:** `[TBD]` — Bab 1.C pada proposal masih kosong; perlu dilengkapi data survei/observasi atau referensi makro UMKM (misalnya publikasi KemenUMKM 2020–2024 yang sudah tercantum di Daftar Pustaka).

## 2. Target Pengguna, RBAC, & Matriks Peran (Human-in-the-Loop)

### Persona Pengguna

| Pengguna | Platform Utama | Kebutuhan Utama |
| :--- | :--- | :--- |
| **Pemilik Usaha Retail Menengah (`admin`)** | Aplikasi Web (React, Tailwind CSS, Vite) | Visibilitas margin secara akurat, kendali anggaran belanja stok, pemantauan peringatan FEFO, persetujuan draf Split-PO, penanganan barang kurang, pengelolaan role/izin staf, serta pencegahan kebocoran kas maupun persediaan. |
| **Staf Gudang (`gudang`)** | Aplikasi Mobile (Flutter) | Pencatatan tanggal kedaluwarsa per kiriman (*batch*), pengelolaan stok produk, serta penerimaan dan pemeriksaan fisik barang melalui foto nota terhadap PO aktif. |
| **Staf Kasir (`kasir`)** | Aplikasi Mobile (Flutter) | Pencatatan transaksi penjualan yang cepat (POS & scan barcode) tanpa akses ke pengaturan harga, PO, maupun persetujuan finansial. |

### Isolasi Hak Akses Berbasis Role (RBAC Dinamis)
Hak akses tidak dikunci pada enum statis, melainkan dikelola melalui tabel `roles` dengan kolom `permissions` (`json`) yang mengisolasi izin per *resource* (tabel/fitur) dalam tiga aksi: `read`, `write`, dan `approve`.

| Role (`slug`) | Contoh Peta Izin (`roles.permissions`) |
| :--- | :--- |
| `admin` (Owner) | `{"*": ["read", "write", "approve"]}` |
| `gudang` | `{"products": ["read", "write"], "product_batches": ["read", "write"], "purchase_orders": ["read"], "goods_receipts": ["read", "write"]}` |
| `kasir` | `{"products": ["read"], "product_batches": ["read"], "sales": ["read", "write"]}` |

### Pembagian Peran Agen AI dan Manusia

Agen AI beroperasi di balik antarmuka operasional (bukan sekadar antarmuka chatbot).

| Proses Bisnis | Tugas Agen AI / Sistem | Keputusan Manusia (Approval Gate) |
| :--- | :--- | :--- |
| **Perencanaan Restock** | Menganalisis kecepatan jual, membandingkan kuotasi antar-pemasok (harga, MOQ, ongkir), dan menyusun draf Split-PO sesuai batas anggaran. | **Pemilik (`approve`)** meninjau, merevisi, menyetujui, atau menolak draf PO sebelum dikirim. |
| **Penerimaan Barang** | Mengekstrak nama barang, jumlah, dan harga dari foto nota, lalu mencocokkannya dengan PO aktif serta menandai selisih. | **Staf gudang (`write` pada `goods_receipts`)** memeriksa fisik barang yang diterima dan mengonfirmasi hasil pencocokan. |
| **Penanganan Barang Kurang** | Mendeteksi kekurangan qty, menyajikan 3 opsi tindakan, dan mencari alternatif pemasok cadangan bila diperlukan. | **Pemilik (`approve`)** memilih salah satu dari 3 opsi tindakan dalam 1 klik. |
| **Proteksi Margin & Harga Jual** | Menghitung ulang HPP rata-rata bergerak, mendeteksi margin di bawah batas minimum toko, dan menyarankan harga jual baru. | **Pemilik (`approve`)** menyetujui atau menyesuaikan perubahan harga jual. |

## 3. Spesifikasi Fungsional (5 Modul Utama)

### Modul 1: POS & Manajemen Inventaris (FEFO & HPP)
- **Platform:** Mobile (kasir/gudang) untuk transaksi & input batch; Web (pemilik) untuk pemantauan stok & peringatan kedaluwarsa.
- **Alur Kerja:**
  1. Staf memindai barcode barang pada layar POS mobile untuk membuat transaksi penjualan.
  2. Sistem memotong stok secara otomatis dari *batch* dengan tanggal kedaluwarsa terdekat (**FEFO**). Jika jumlah beli melebihi sisa *batch* terlama, sistem memotong *batch* berikutnya secara berurutan.
  3. Saat barang masuk dikonfirmasi, sistem mencatat *batch* baru beserta tanggal kedaluwarsa (terhubung ke `po_id` dan `goods_receipt_id`) dan menghitung ulang HPP menggunakan metode **rata-rata bergerak (*moving average*)**:
     $$\text{HPP}_{\text{baru}} = \frac{(\text{stok\_lama} \times \text{hpp\_lama}) + (\text{qty\_masuk} \times \text{harga\_baru})}{\text{total\_stok}}$$
  4. Pekerjaan terjadwal (*Laravel Scheduler*) memantau seluruh *batch* aktif dan memicu peringatan kedaluwarsa untuk barang yang mendekati tanggal kedaluwarsa, sekaligus menandai batch lewat tanggal menjadi `EXPIRED`.
- **Kriteria Penerimaan (*Acceptance Criteria*):**
  - Transaksi POS selalu memotong *batch* dengan `expired_date` paling dekat yang masih memiliki stok > 0.
  - Perhitungan HPP pasca-penerimaan barang 100% sesuai dengan perhitungan manual pada semua kasus uji.
  - Peringatan kedaluwarsa muncul minimal **30 hari** sebelum tanggal kedaluwarsa *batch*.
- **Edge Cases `[USULAN]`:**
  - *Batch* yang sudah melewati tanggal kedaluwarsa tidak boleh ikut terpotong saat penjualan POS dan harus ditandai status `EXPIRED`.
  - Transaksi penjualan ditolak apabila total stok aktif lintas *batch* tidak mencukupi.

### Modul 2: Perencanaan Restock & Optimasi Split-PO
- **Platform:** Web (pemilik) untuk konfigurasi anggaran, pemicu/tinjauan rekomendasi, dan persetujuan PO.
- **Alur Kerja:**
  1. Agen AI membaca sisa stok aktif dan rata-rata penjualan harian (*velocity*) seluruh produk.
  2. Untuk produk yang mendekati titik pesan ulang (*reorder point*), agen mengambil kuotasi dari API pemasok (atau simulator API / katalog lokal cadangan) yang memuat harga satuan, *Minimum Order Quantity* (MOQ), dan ongkos kirim.
  3. Agen mengoptimasi kombinasi pembelian per pemasok (**Split-PO**) untuk mendapatkan total biaya termurah tanpa melampaui batas anggaran toko (contoh: maksimal Rp5.000.000).
  4. Agen menyimpan hasil optimasi sebagai draf PO per pemasok dengan status `PENDING_APPROVAL`.
  5. Pemilik meninjau rincian draf Split-PO di dashboard web, lalu dapat menyetujui, mengubah qty/item, atau menolak draf tersebut.
- **Kriteria Penerimaan:**
  - Total nominal seluruh draf Split-PO dalam satu siklus restock **tidak pernah melebihi** batas anggaran yang ditetapkan pemilik (100% kepatuhan).
  - Tidak ada PO yang berstatus dikirim/aktif sebelum mendapat persetujuan eksplisit pemilik.
  - Setiap draf PO memenuhi syarat MOQ masing-masing pemasok.

### Modul 3: Rekonsiliasi Foto Nota
- **Platform:** Mobile (staf gudang) untuk pengambilan foto nota & verifikasi fisik; Web (pemilik) untuk visibilitas audit.
- **Alur Kerja:**
  1. Staf memilih PO aktif yang barangnya datang, lalu memfoto nota fisik dari pemasok melalui aplikasi mobile.
  2. `[USULAN]` Sistem melakukan pra-pemrosesan gambar (koreksi kontras dan kemiringan) sebelum ekstraksi sesuai saran Tabel 6.1 proposal.
  3. Agen AI (Vision/LLM) yang dijalankan via Laravel Queue mengekstrak daftar nama barang, jumlah diterima, dan harga beli per item dari foto nota.
  4. Sistem mencocokkan hasil ekstraksi dengan baris item pada PO aktif, lalu menandai item yang sesuai (`MATCH`), kurang (`SHORTAGE`), berlebih (`OVERAGE`), atau selisih harga (`PRICE_MISMATCH`). Item ekstra di luar PO tetap tercatat dengan `po_item_id` bernilai `null`.
  5. Staf memeriksa fisik barang terhadap daftar hasil rekonsiliasi, melakukan koreksi manual jika ada kolom yang salah baca, lalu mengirimkan konfirmasi penerimaan.
- **Kriteria Penerimaan:**
  - Akurasi ekstraksi kolom nota (nama barang, jumlah, harga) mencapai **>= 90%** pada pengujian minimal 30 nota.
  - Total waktu rekonsiliasi dari pengambilan foto hingga konfirmasi **<= 2 menit per nota**.
  - Seluruh selisih jumlah maupun harga tertandai secara visual sebelum konfirmasi.

### Modul 4: Penanganan Barang Kurang (*Shortage Resolution*)
- **Platform:** Web (pemilik) untuk pengambilan keputusan 1-klik.
- **Alur Kerja:**
  1. Jika hasil rekonsiliasi nota menunjukkan `qty_diterima < qty_dipesan`, sistem membuat tiket selisih barang kurang (`shortage_resolutions`) dan memberi notifikasi ke pemilik.
  2. Agen AI menyajikan **3 opsi tindakan dalam 1 klik**:
     - **Opsi 1 — Terima Parsial & Tutup PO (`PARTIAL_CLOSE`):** Mencatat hanya jumlah yang benar-benar diterima ke stok/batch dan menutup sisa PO.
     - **Opsi 2 — Tunggu Kiriman Susulan (`BACKORDER`):** Mencatat barang yang sudah masuk dan membuat catatan *backorder* untuk sisa kekurangan dari pemasok yang sama.
     - **Opsi 3 — Cari Pemasok Cadangan (`ALT_SUPPLIER`):** Memicu agen AI mencari kuotasi pemasok alternatif untuk sisa barang yang kurang dan menyusun draf PO susulan (`PENDING_APPROVAL`).
  3. Pemilik memilih salah satu opsi; sistem mengeksekusi perubahan status PO dan inventaris sesuai pilihan.
- **Kriteria Penerimaan:**
  - Ketiga opsi berjalan penuh dari notifikasi selisih hingga pembaruan status PO/stok.
  - Opsi 3 tetap melewati gerbang persetujuan pemilik sebelum draf PO cadangan disetujui.

### Modul 5: Proteksi Margin
- **Platform:** Web (pemilik).
- **Alur Kerja:**
  1. Setiap kali HPP rata-rata bergerak diperbarui (setelah penerimaan barang dengan harga beli baru), sistem menghitung ulang persentase margin produk terhadap harga jual aktif.
  2. Apabila margin aktual berada di bawah batas minimum yang ditetapkan toko per produk/kategori, sistem memunculkan peringatan margin (`margin_alerts`) beserta rekomendasi harga jual baru untuk memulihkan target margin.
  3. Pemilik meninjau peringatan dan menyetujui atau menyesuaikan harga jual baru sebelum diterapkan ke POS.
- **Kriteria Penerimaan:**
  - Peringatan margin terpicu otomatis segera setelah HPP baru menyebabkan margin turun di bawah ambang minimum.
  - Harga jual di POS tidak berubah secara sepihak tanpa persetujuan pemilik.

## 4. Spesifikasi Integrasi Agen AI & Kontrak Tool `[USULAN]`

> **Status:** Proposal mencantumkan pola penalaran dan tindakan (**ReAct**) serta 5 fungsi *tool* (Tabel 3.1), sedangkan nama/versi model LLM/Vision masih bertanda `????`. Orkestrator telah diperbarui menjadi **Full Laravel PHP + Octane + Laravel Queue**.

### Konfigurasi Model & Orkestrasi
- **Pola Agen:** ReAct (*Reasoning and Acting*) dengan *structured tool calling* (referensi Yao *et al.*, ICLR 2023).
- **Orkestrator:** Layanan **Full Laravel PHP** dengan **Laravel Octane** sebagai runtime HTTP; seluruh loop agen ReAct, ekstraksi foto nota Vision/LLM, dan optimasi Split-PO dijalankan secara asinkron melalui **Laravel Queue (`jobs`)** dengan batas iterasi maksimum (misalnya 6 langkah per sesi) dan *timeout* agar worker Octane tidak terblokir.
- **Audit Log Terstruktur:** Setiap iterasi ReAct dan pemanggilan *tool* dicatat pada tabel `ai_agent_logs` (`session_id`, `workflow_type`, `step_number`, `tool_name`, `input_payload`, `output_payload`, `reasoning_text`, `status`, `duration_ms`).
- **Model LLM & Vision `[USULAN]`:** Model multimodal yang mendukung *function calling* dan ekstraksi gambar dalam satu API (misalnya **Gemini 2.5 Flash** atau alternatif setara seperti **GPT-4o-mini**), dibungkus di balik *service interface* Laravel agar mudah diganti sesuai kuota/lisensi tim.
- **Keamanan Eksekusi:** Agen tidak memiliki *tool* untuk mengirim PO ke pemasok secara langsung atau mengubah harga jual final; seluruh aksi mutasi finansial berhenti di status `PENDING_APPROVAL`.

### Kontrak 5 Tool Agen AI `[USULAN]`

| Nama Tool (Proposal) | Input Parameter `[USULAN]` | Output Ringkas `[USULAN]` | Deskripsi Fungsi |
| :--- | :--- | :--- | :--- |
| `get_low_stock_and_velocity()` | `store_id`, `lookback_days` (default: 14), `threshold_days_cover` | Daftar `{product_id, sku, current_stock, avg_daily_sales, days_of_supply, min_stock}` | Membaca sisa stok aktif dan rata-rata penjualan harian untuk mengidentifikasi kebutuhan restock. |
| `fetch_supplier_quotes()` | `product_ids[]`, `include_local_fallback` (bool) | Daftar `{supplier_id, product_id, unit_price, moq, shipping_cost, source}` | Mengambil harga satuan, MOQ, dan ongkos kirim dari API pemasok / simulator API (dengan cadangan katalog lokal). |
| `optimize_split_po()` | `needed_items[]`, `quotes[]`, `max_budget` | Rencana alokasi `{supplier_id, items[], subtotal, shipping_cost, total}` + `total_spend` + `unfulfilled_items[]` | Menghitung kombinasi pembelian termurah lintas pemasok dengan memenuhi MOQ dan batas `max_budget`. |
| `create_draft_po(status="PENDING_APPROVAL")` | `store_id`, `supplier_id`, `items[]`, `shipping_cost`, `agent_metadata` | `{po_id, po_number, status: "PENDING_APPROVAL", total_amount}` | Menyimpan draf PO per pemasok ke MySQL 8 untuk ditinjau dan disetujui pemilik. |
| `extract_and_reconcile_receipt()` | `po_id`, `receipt_image_url` | `{extracted_items[], discrepancies[], summary_status}` | Mengekstrak nama barang, qty, dan harga dari foto nota, lalu mencocokkannya dengan item PO aktif. |

## 5. Arsitektur Teknis & Skema Basis Data (MySQL 8 — 16 Tabel Domain)

### Arsitektur Sistem & Tech Stack

| Komponen | Teknologi | Versi | Tanggung Jawab Utama |
| :--- | :--- | :--- | :--- |
| **Web Frontend** | React, Tailwind CSS, Vite | `[TBD]` | Dashboard pemilik: pemantauan stok, peringatan FEFO, proteksi margin, persetujuan Split-PO, penanganan barang kurang, manajemen role/RBAC. |
| **Mobile Frontend** | Flutter, Bloc, Freezed, Dependency Injection | `[TBD]` | Aplikasi staf kasir & gudang: POS, pemindaian barcode, pencatatan tanggal kedaluwarsa, pengambilan & konfirmasi foto nota. |
| **Backend (Monolitik Terpadu)** | PHP dengan **Laravel + Laravel Octane** | `[TBD]` | Autentikasi Sanctum, RBAC dinamis (`roles.permissions`), data master, transaksi POS & FEFO, komputasi HPP rata-rata bergerak, optimasi Split-PO, *scheduled job* FEFO, dan orkestrasi agen AI (ReAct + tool calling via Laravel Queue). |
| **Basis Data** | **MySQL 8 (InnoDB, `utf8mb4`)** | 8.x | Penyimpanan relasional terpusat (16 tabel domain + 3 migrasi sistem Laravel) dengan transaksi ACID dan *row locking* (`FOR UPDATE`). |
| **Integrasi Pemasok** | API Pemasok / Simulator API Multi-Supplier | `[TBD]` | Sumber kuotasi harga, MOQ, dan ongkos kirim; dilengkapi fallback katalog harga lokal. |

### Konvensi Skema & Urutan Migrasi (19 File Migrasi)
- **3 Migrasi Sistem Laravel (Fase 0):** `cache` (`cache`, `cache_locks`), `jobs` (`jobs`, `job_batches`, `failed_jobs`), dan `personal_access_tokens` (Sanctum).
- **16 Tabel Domain (Fase 1–4):** Berbasis 14 tabel inti PRD ditambah `roles` (RBAC berbasis JSON per tabel/fitur) dan `ai_agent_logs` (audit trail eksekusi ReAct), disusun bebas *circular FK* (`stores` -> `roles` -> `users`; modul pengadaan sebelum `product_batches` -> `sales` -> `sale_items`).
- **Tipe Data MySQL:** `id()` (`BIGINT UNSIGNED`), `decimal(14, 2)` untuk uang/HPP, `unsignedInteger` untuk stok/qty, `enum(...)` native MySQL untuk kolom status/kategori tetap, dan `json` native MySQL 8 untuk metadata AI serta `roles.permissions`.

### Daftar 16 Tabel Domain MySQL 8 (Urutan Migrasi)

| No. | Nama Tabel | Peran Utama | Kolom Kunci & Relasi Penting |
| :--- | :--- | :--- | :--- |
| 1 | `stores` | Data gerai minimarket | `id`, `name`, `address`, `default_min_margin_pct`, `default_restock_budget` |
| 2 | `roles` | Isolasi tugas & izin per tabel/fitur | `id`, `store_id` (FK nullable), `name`, `slug`, `description`, `permissions` (`json`: `read`/`write`/`approve`), `is_system` |
| 3 | `users` | Akun pemilik, gudang, dan kasir | `id`, `store_id` (FK), `role_id` (FK -> `roles`), `name`, `email` (unique), `password` |
| 4 | `products` | Data master SKU produk | `id`, `store_id` (FK), `barcode` (unique per store), `name`, `unit`, `selling_price`, `current_hpp`, `min_margin_pct`, `reorder_point`, `is_active` |
| 5 | `suppliers` | Data master pemasok | `id`, `store_id` (FK), `name`, `api_endpoint`, `is_api_enabled`, `default_shipping_cost`, `is_active` |
| 6 | `supplier_quotes` | Kuotasi API & cadangan katalog harga lokal | `id`, `supplier_id` (FK), `product_id` (FK), `unit_price`, `moq`, `shipping_cost`, `source` (`enum`: `API`, `LOCAL_CATALOG`), `fetched_at` |
| 7 | `purchase_orders` | Header PO / draf Split-PO per pemasok | `id`, `store_id` (FK), `supplier_id` (FK), `po_number` (unique), `status` (`enum`), `budget_cap`, `shipping_cost`, `total_amount`, `approved_by` (FK), `approved_at`, `agent_metadata` (`json`) |
| 8 | `purchase_order_items` | Detail item yang dipesan pada PO | `id`, `po_id` (FK), `product_id` (FK), `qty_ordered`, `unit_price`, `subtotal` |
| 9 | `goods_receipts` | Header penerimaan barang & foto nota | `id`, `po_id` (FK), `received_by` (FK), `receipt_image_url`, `reconciliation_status` (`enum`), `received_at`, `extraction_metadata` (`json`) |
| 10 | `goods_receipt_items` | Hasil ekstraksi nota & selisih terhadap PO | `id`, `receipt_id` (FK), `po_item_id` (FK nullable), `extracted_name`, `qty_received`, `unit_price_invoiced`, `discrepancy_type` (`enum`: `MATCH`, `SHORTAGE`, `OVERAGE`, `PRICE_MISMATCH`) |
| 11 | `shortage_resolutions` | Tindakan pemilik atas barang kurang (3 opsi) | `id`, `receipt_item_id` (FK), `resolution_type` (`enum` nullable), `shortage_qty`, `follow_up_po_id` (FK nullable), `resolved_by` (FK), `resolved_at`, `status` (`enum`: `OPEN`, `RESOLVED`) |
| 12 | `product_batches` | Pelacakan stok per kiriman untuk FEFO | `id`, `product_id` (FK), `po_id` (FK nullable), `goods_receipt_id` (FK nullable), `batch_code`, `qty_initial`, `qty_remaining`, `purchase_price`, `expired_date`, `status` (`enum`); composite index `(product_id, status, expired_date)` |
| 13 | `sales` | Header transaksi penjualan POS | `id`, `store_id` (FK), `cashier_id` (FK), `invoice_number` (unique), `total_amount`, `sold_at` |
| 14 | `sale_items` | Detail item terjual & pemotongan batch FEFO | `id`, `sale_id` (FK), `product_id` (FK), `batch_id` (FK), `qty`, `unit_price`, `hpp_snapshot` |
| 15 | `margin_alerts` | Peringatan margin rendah & saran harga jual | `id`, `product_id` (FK), `old_hpp`, `new_hpp`, `current_selling_price`, `current_margin_pct`, `suggested_selling_price`, `status` (`enum`), `decided_by` (FK), `decided_at` |
| 16 | `ai_agent_logs` | Audit trail setiap iterasi ReAct & tool calling | `id`, `store_id` (FK), `triggered_by` (FK nullable), `session_id` (`uuid`), `workflow_type` (`enum`), `step_number`, `tool_name`, `input_payload` (`json`), `output_payload` (`json`), `reasoning_text`, `status` (`enum`), `duration_ms`, `created_at` |

## 6. Persyaratan Non-Fungsional & Kendala Teknis

- **Kendali Finansial, RBAC & Keamanan:** Isolasi hak akses per tabel/fitur melalui `roles.permissions` (`read`/`write`/`approve`) yang di-cache per `role_id` lewat Laravel Cache (menghindari *state leak* pada static property di Laravel Octane). Seluruh mutasi finansial wajib mencatat identitas penyetuju (`*_by`) dan waktu persetujuan (`*_at`).
- **Integritas Transaksi & Concurrency Octane:** Seluruh tabel wajib memakai engine **InnoDB**; pemotongan stok FEFO dan perhitungan ulang HPP dijalankan atomik dalam `DB::transaction()` menggunakan `lockForUpdate()` pada baris `product_batches` (urutan `expired_date ASC`) dan `products` untuk mencegah *race condition* antar-worker Octane.
- **Responsivitas Runtime Octane:** Proses berlatensi tinggi (loop agen AI ReAct dan ekstraksi foto nota Vision/LLM) wajib diproses secara asinkron melalui Laravel Queue (`jobs`) agar tidak memblokir worker HTTP Octane.
- **Ketahanan Ekstraksi Nota:** Akurasi ekstraksi bergantung pada kualitas foto nota; sistem perlu menyertakan tahap pra-pemrosesan (koreksi kontras dan kemiringan) serta kemampuan koreksi manual cepat oleh staf sebelum konfirmasi.
- **Ketahanan Integrasi Pemasok:** Jika API pemasok tidak tersedia atau gagal diakses, sistem harus dapat beralih secara mulus ke katalog harga lokal sebagai cadangan.
- **Kepatuhan Data Uji (Kompetisi):** Untuk tahap demo dan pengujian kompetisi, seluruh data transaksi, produk, dan nota menggunakan data sintetis/dummy tanpa membocorkan data pribadi toko asli.

## 7. Metrik Keberhasilan & Rencana Pengujian

> **Catatan:** Seluruh angka pada tabel berikut adalah **target keberhasilan** dari Tabel 5.1 proposal yang akan diuji pada Fase 4, bukan hasil pengukuran yang sudah diperoleh.

| Indikator | Target | Metode Pengukuran |
| :--- | :--- | :--- |
| **Akurasi ekstraksi nota** | >= 90% kolom benar | Uji minimal 30 nota; bandingkan hasil ekstraksi kolom dengan input manual. |
| **Waktu rekonsiliasi nota** | <= 2 menit per nota | Ukur durasi mulai dari pengambilan foto nota di mobile hingga konfirmasi selesai. |
| **Ketepatan FEFO dan HPP** | 100% kasus uji lulus | Bandingkan potongan batch FEFO dan HPP rata-rata bergerak dengan perhitungan manual. |
| **Kepatuhan anggaran PO** | 100% draf tidak melebihi batas | Uji berbagai skenario batas anggaran pada optimasi Split-PO. |
| **Kejadian *stockout* barang laku** | Turun >= 20% | Bandingkan frekuensi *stockout* 4 minggu sebelum dan saat uji coba operasional. |
| **Peringatan kedaluwarsa** | Muncul >= 30 hari sebelumnya | Uji penjadwalan FEFO menggunakan data *batch* dengan variasi tanggal kedaluwarsa. |

## 8. Tahapan Pengembangan, Pembagian Peran, & Roadmap Pascakompetisi

### Pembagian Peran Teknis Tim Bismillah 77 `[TBD]`

| Anggota Tim | Peran Teknis `[TBD]` |
| :--- | :--- |
| **Rizkyan Dwi Fahrizah** | `[TBD]` |
| **Akmal Ramadhan Ranjita Wirasena** | `[TBD]` |
| **Ahmad Pradipta** | `[TBD]` |
| **A. Ravi Rajab** | `[TBD]` |

### Tahapan Pengembangan & Kriteria Selesai

| Fase | Lingkup Pekerjaan | Kriteria Selesai (*Definition of Done*) | Jadwal `[TBD]` |
| :--- | :--- | :--- | :--- |
| **1. Fondasi & POS** | Skema 16 tabel domain MySQL 8 (InnoDB) + 3 migrasi sistem Laravel, autentikasi Sanctum & RBAC dinamis (`roles.permissions`), POS mobile, pemotongan batch FEFO, komputasi HPP. | Transaksi POS memotong *batch* yang tepat; HPP sesuai hitungan manual; isolasi role berjalan. | `[TBD]` |
| **2. Gudang & Nota** | Pengambilan foto nota, ekstraksi Vision/LLM via Laravel Queue, rekonsiliasi terhadap PO, 3 opsi barang kurang. | Ketiga opsi penanganan barang kurang berjalan dan seluruh selisih tertandai. | `[TBD]` |
| **3. Restock & Margin** | Integrasi kuotasi pemasok (API/simulator), optimasi Split-PO, alur persetujuan pemilik, saran harga margin, pencatatan `ai_agent_logs`. | Draf Split-PO tidak melebihi batas anggaran dan berhenti pada status menunggu persetujuan. | `[TBD]` |
| **4. Pengujian** | Uji *end-to-end*, uji minimal 30 nota, perbaikan *bug*, dan finalisasi dokumentasi. | Seluruh target pada Tabel Metrik Keberhasilan telah diukur dan terdokumentasi. | `[TBD]` |

### Rencana Implementasi Pascakompetisi
1. **Uji coba lapangan (pilot):** Implementasi pada 1–2 toko kelontong modern atau minimarket mandiri di Surabaya.
2. **Ekspansi integrasi pemasok:** Penambahan koneksi API dan katalog distributor lokal.
3. **Fitur lanjutan:** Transfer stok antargerai (*multi-branch stock transfer*) dan laporan laba rugi otomatis.

## 9. Daftar Item Terbuka untuk Review Tim `[TBD]`

1. **Konfirmasi Model AI & Versi Dependensi:** Pilih model LLM/Vision final serta versi dependensi pada Tabel Tech Stack (Laravel, Octane, MySQL 8, React, Flutter).
2. **Penyelarasan Diagram ERD Proposal:** Diagram ERD pada Lampiran B (Gambar 8.4) proposal sebelumnya merujuk pada 14 tabel PostgreSQL; selaraskan dengan skema final **16 tabel domain MySQL 8 (InnoDB)** (penambahan `roles` dan `ai_agent_logs` serta `goods_receipt_id` di `product_batches`).
3. **Penetapan Peran & Jadwal:** Isi kolom peran teknis untuk 4 anggota Tim Bismillah 77 dan target tanggal tiap fase pada Bagian 8.
4. **Layar Aplikasi (UI Wireframe):** Lengkapi keterangan layar aplikasi (Gambar 8.1–8.3 pada proposal) agar selaras dengan *user flow* Web dan Mobile.
