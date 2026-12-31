# Otonota · Panduan desain frontend

Otonota membantu pemilik, kasir, dan staf gudang menjalankan toko. Dahulukan informasi yang menentukan tindakan berikutnya. Pemilik perlu melihat risiko stok dan keputusan tertunda. Kasir perlu menemukan produk, memeriksa total, lalu menerima uang. Staf gudang perlu membandingkan barang datang dengan PO.

## Sebelum mengubah UI

1. Temukan halaman terdekat di tabel [Pola halaman](#pola-halaman). Baca komponen itu beserta CSS yang mengaturnya.
2. Gunakan komponen, kelas, dan variabel yang sudah tersedia. Pertahankan React, TypeScript `strict`, Tailwind CSS, Vite, dan kontrak API lokal.
3. Batasi pekerjaan UI web ke `frontend/`. Pertahankan fungsi, izin, dan alur transaksi yang tidak diminta untuk diubah.
4. Bila keputusan desain berubah, perbarui bagian terkait di panduan ini bersama kodenya.

**Dua keputusan visual yang perlu dipertahankan**

- Bagian bawah sidebar hanya memuat status sesi dan tombol pembaruan data. Tanpa ilustrasi toko. Ikon toko di header tetap digunakan.
- Kolom pencarian memiliki **satu bingkai fokus** yang mencakup ikon dan input. Hindari garis hijau tebal di dalam kolom.

## Peta implementasi

| Sumber | Gunakan untuk |
| --- | --- |
| [src/index.css](./src/index.css) | Variabel `:root`, token Tailwind `@theme`, font lokal, kelas dasar, formulir dan tata letak |
| [src/App.css](./src/App.css) | Fokus input, login, katalog, inventaris, transaksi dan tabel penerimaan |
| [workspace.css](./src/components/workspace.css) | Tampilan akhir `.app`, sidebar, header, ringkasan, grafik, breakpoint dan animasi |
| [ui.tsx](./src/ui.tsx) | `Tile`, `Label`, `Heading`, `Field`, `Stat` dan `Modal` |
| [Shell.tsx](./src/components/Shell.tsx) · [navigation.ts](./src/components/navigation.ts) | Kerangka halaman, judul, ikon, pencarian menu dan navigasi responsif |
| [App.tsx](./src/App.tsx) · [access.ts](./src/access.ts) | Sesi, rute hash, data dan izin peran |
| [Panel pemilik](./src/owner/OwnerPages.tsx) · [model](./src/owner/model.ts) · [integrasi](./src/owner/gateway.ts) | Antrean persetujuan, tab operasional dan pemisahan data demo dari API |

Periksa aturan yang berlaku pada elemen di browser. Misalnya, `index.css` menetapkan lebar awal sidebar, lalu `.app aside` di `workspace.css` menerapkan `--rail`. Untuk kebutuhan satu halaman, batasi selector ke komponen tersebut agar tampilan halaman lain tetap stabil.

## Warna

Gunakan nama variabel atau kelas yang ada saat menulis kode. Nilai heksadesimal berikut memudahkan pemeriksaan visual.

| Variabel atau kelas | Warna | Pemakaian |
| --- | --- | --- |
| `--paper` · `bg-cream` | `#FCF9F4` | Latar aplikasi dan isian formulir |
| `bg-ivory` | `#FFFFFF` | Kartu, header, dialog dan pencarian |
| `--pine` | `#143E32` | Sidebar, kartu omzet, avatar dan aksi utama ringkasan |
| `--action` · `text-sage-dark` | `#1B5844` | Tombol utama, tautan dan ikon interaktif |
| `--lime` | `#CFEAAE` | Menu aktif pada sidebar gelap dan aksen kontras |
| `--mint` · `bg-mint` | `#E4EFE7` | Status positif, latar ikon dan pilihan aktif ringan |
| `--color-sage` | `#9BBC86` | Aksen grafik dan garis saat penunjuk berada di atas kartu |
| `--ink` · `text-ink` | `#182F28` | Judul, jumlah, harga dan teks utama |
| `--sub` · `text-ink-muted` | `#52675F` | Keterangan, satuan dan teks sekunder |
| `--line` · `border-border-soft` | `#DFE7E0` | Batas kartu dan pemisah baris |
| `--fog` | `#F3F6F3` | Kontrol dan bidang netral |
| `.tag.amber` | `#945112` di atas `#FFEFCF` | Stok menipis atau menunggu persetujuan |
| `.tag.rose` | `#AE422F` di atas `#FFE9E3` | Kedaluwarsa, selisih atau kondisi kritis |

Sertakan teks pada status, misalnya **Kurang 2 unit** atau **Menunggu persetujuan**. Gunakan warna sebagai penguat. Pertahankan latar terang dan bayangan tipis. Batasi gradasi dekoratif pada latar login dan pola garis halus kartu omzet.

## Tipografi dan bahasa

- Gunakan font lokal [DM](./src/assets/dm.woff2) untuk isi, angka dan kontrol. Dasar teks 15 px dengan tinggi baris 1,45. Paragraf 14 px dan keterangan 13 px.
- Gunakan [Plus](./src/assets/plus.woff2) bobot 700 untuk judul halaman. Ukuran desktop `clamp(26px, 2.1vw, 34px)`. Judul bagian 19–20 px, subjudul 16 px.
- Salam di [DashboardHeading](./src/components/DashboardHeading.tsx) memakai DM bobot 500 dan nama berbobot 800. Angka statistik menggunakan DM bobot 750. Gunakan angka tabular saat membandingkan nominal dalam kolom.
- Gunakan bahasa Indonesia singkat. Mulai tombol dengan tindakan, seperti **Tambah produk**, **Susun rencana restok**, atau **Konfirmasi pembayaran**. Tulis label sebagai kalimat biasa. Huruf kapital penuh digunakan untuk merek, singkatan dan kelompok navigasi.
- Pakai [formatRp](./src/api/client.ts) untuk rupiah, misalnya `Rp 19.500`. Sertakan satuan stok. Gunakan [utilitas WIB](./src/utils/time.ts) untuk waktu transaksi. Pertahankan tanggal kedaluwarsa batch sebagai tanggal kalender.

## Tata letak dan komponen

**Kerangka.** Gunakan satu `Shell`. Halaman biasa mendapat judul dan penjelasan dari `navigation.ts`. Hindari menambah `h1` kedua. Pertahankan kelompok **TOKO**, **PENGADAAN**, dan **KELOLA**. Gunakan [logo terang](./src/assets/brand-light.svg) pada sidebar dan [logo gelap](./src/assets/logo.svg) saat login.

**Ruang.** Gunakan `.stack` untuk susunan vertikal dengan jarak 18 px, `.row` untuk kelompok horizontal 12 px, `.chips` untuk pilihan 8 px, dan `.fields` untuk isian 14 px. Tambahkan `.spread` untuk memisahkan label dan nilai, serta `.wrap` jika baris dapat memanjang.

**Kartu.** Gunakan `.card` untuk satu kelompok tugas. Standar desktop memakai latar putih, garis 1 px, radius 18 px dan padding 22 px. Kartu ringkasan memakai radius 20 px. Gunakan `.line` untuk daftar dalam kartu agar data mudah dipindai.

**Tombol.** Pilih satu tindakan utama per kelompok tugas dengan `.primary`. Gunakan tombol putih bergaris untuk alternatif, `.link` untuk navigasi ringan dan `.danger` untuk tindakan merusak. Kontrol standar setinggi minimal 44 px dengan radius 11 px. Gunakan ikon garis dari `lucide-react`, umumnya 19–20 px. Beri tombol ikon nama aksesibel.

**Pencarian.** Bedakan tombol `.launch-search` di header yang membuka pencarian menu dengan `.search` untuk menyaring data. Pertahankan pintasan Ctrl/Cmd + K. Pada `.search`, input harus menjadi anak langsung agar aturan fokus di `App.css` bekerja. Contoh di dalam komponen yang memiliki state `query` dan `setQuery` serta ikon `Search` dari Lucide.

```tsx
<div className="search">
  <Search size={20} aria-hidden="true" />
  <input
    type="search"
    aria-label="Cari produk"
    placeholder="Cari nama atau barcode"
    value={query}
    onChange={(event) => setQuery(event.target.value)}
  />
</div>
```

Saat input aktif, pembungkus mendapat garis `#568271` dan halo 3 px dengan opasitas 10%. Tombol kamera atau tambah di dalam pencarian tetap memiliki indikator fokus keyboard sendiri. Jangan menghapus fokus secara global.

**Formulir dan dialog.** Gunakan label yang selalu terlihat. Tempatkan satuan pada label seperti **Harga jual (Rp)**. Gunakan `Modal` untuk tugas singkat, sediakan cara membatalkan dengan Escape dan kembalikan fokus ke pemicu. Tampilkan selisih atau kesalahan di dekat data yang harus diperiksa.

## Pola halaman

| Halaman acuan | Pola yang dipertahankan |
| --- | --- |
| [Login](./src/App.tsx) | Kartu terpusat dengan lebar maksimal 480 px. Pisahkan akses cepat demo dari formulir utama. |
| [Ringkasan](./src/components/AdminDashboard.tsx) · [Grafik](./src/components/SalesChart.tsx) | Tonjolkan omzet pada kartu pertama. Susun metrik, tren tujuh hari, persetujuan, prioritas restok dan peringatan FEFO. Nyatakan cakupan data grafik. |
| [Transaksi dan persetujuan](./src/components/AdminDashboard.tsx) | Tampilkan identitas, status dan nominal di baris ringkas. Buka rincian transaksi di tempat. Arahkan keputusan ke halaman terkait. |
| [Inventaris](./src/components/KelolaProdukView.tsx) | Pencarian, filter stok dan tambah produk di atas daftar. Buka detail batch dan edit produk dari baris terkait. |
| [Kasir](./src/components/PosView.tsx) · [Kartu produk](./src/components/ProductCard.tsx) | Katalog, pemindai barcode dan keranjang. Tampilkan diskon, total, uang diterima dan kembalian. Checkout hanya tunai. Jangan memunculkan kembali generator QRIS, biaya atau pemeriksaan Midtrans. |
| [Restok](./src/components/RestockAgentView.tsx) · [Penerimaan](./src/components/PenerimaanView.tsx) | Perlihatkan anggaran, rincian per pemasok dan status PO. Tandai selisih kuantitas atau harga sebelum menyimpan. Pertahankan tiga opsi penanganan barang kurang. |
| [Harga dan pengaturan](./src/components/MarginAndNotifView.tsx) | Bandingkan HPP, margin dan harga usulan. Pisahkan pengaturan pemasok, notifikasi dan sinkronisasi dari keputusan harga. |
| [Pegawai](./src/components/PegawaiRoleView.tsx) · [Izin](./src/components/RolePermissions.tsx) | Tampilkan status akun dan pratinjau halaman yang dapat diakses sebelum izin disimpan. |

### Panel pemilik

Ikuti [panduan integrasi](./src/owner/README.md). Pertahankan penanda demo di semua halaman simulasi. Di sesi toko, tampilkan keterangan jika API belum menyediakan fitur atau data. Tampilkan status WhatsApp berdasarkan hasil pengiriman yang diketahui.

Gunakan `Table` dan `Tabs` dari [shared.tsx](./src/owner/shared.tsx). Tabel panel pemilik menampilkan label kolom di samping nilai pada layar hingga 700 px. Susun judul dan sel dengan urutan yang sama. Gunakan `Modal` untuk meninjau keputusan pemilik dan sebutkan dampak tindakan di tombol konfirmasi.

## Responsivitas

| Ukuran layar | Perilaku |
| --- | --- |
| Desktop lebar | Sidebar tetap 238 px, berjarak 16 px dari tepi, radius 24 px. Area isi maksimal 1510 px dengan jarak horizontal `--space`. |
| Lebar ≤ 1230 px | Sidebar mengecil ke 215 px. Kartu lebih rapat. Ikuti aturan grid statistik di `workspace.css` karena ruang berubah saat sidebar disembunyikan. |
| Lebar ≤ 960 px | Sidebar menjadi menu geser. Navigasi bawah tetap terlihat. Sisakan ruang agar aksi terakhir dapat digulir ke atas navigasi. |
| Lebar ≤ 820 px | Tabel penerimaan menjadi kelompok baris berlabel. Pertahankan `data-label` di setiap sel. |
| Lebar ≤ 760 px | Jarak horizontal 14 px. Formulir dan area POS satu kolom, statistik dan katalog dua kolom. Input utama 16 px. Tombol keranjang mengambang di atas navigasi bawah. |
| Lebar ≤ 420 px | Tombol rencana restok selebar area isi. Kontrol grafik dapat pindah baris. Uji label panjang dan angka jutaan. |

Gunakan transisi warna 140–180 ms. Pertahankan animasi masuk yang ringan pada ringkasan dan menu geser. Hormati `prefers-reduced-motion`. Konten dan kontrol harus langsung dapat digunakan ketika animasi dimatikan.

## Pemeriksaan sebelum selesai

- [ ] Uji tampilan yang berubah pada desktop 1440 px dan ponsel 390 px. Cek juga sekitar 960 px jika navigasi berubah. Pastikan tidak ada gulir horizontal seluruh halaman atau tombol tertutup.
- [ ] Uji dengan Tab, Enter dan Escape. Pastikan fokus terlihat, menu aktif memiliki `aria-current`, dan tombol pilihan menggunakan `aria-pressed` bila sesuai.
- [ ] Periksa kondisi memuat, kosong, pencarian tanpa hasil, gagal dan berhasil. Gunakan `role="status"` untuk umpan balik biasa dan `role="alert"` untuk kesalahan. Bedakan kegagalan API dari stok atau omzet nol.
- [ ] Pertahankan pembatasan peran. Pengiriman PO, penyelesaian selisih dan perubahan harga memerlukan persetujuan pemilik. Hindari pengiriman ganda saat permintaan berjalan. Otorisasi tetap perlu diperiksa server.
- [ ] Jalankan `npm run build`, `npm run lint -- --deny-warnings` dan `npm test` dari `frontend/`. Lihat [README](./README.md) untuk cara menjalankan aplikasi. Catat jika pengujian memakai data simulasi.
