# Frontend Otonota

Aplikasi web ini memakai React, TypeScript dalam mode `strict`, Tailwind CSS, dan Vite.

## Menjalankan aplikasi

Gunakan Node.js 24 atau 26 dan npm. Jalankan perintah berikut dari folder `frontend`.

```sh
npm ci
npm run dev
```

Buka alamat yang ditampilkan Vite, biasanya `http://localhost:5173`. Login dan data aplikasi memerlukan backend Laravel. Saat pengembangan, Vite meneruskan permintaan `/api` dan `/storage` ke `http://127.0.0.1:8000` melalui `vite.config.ts`.

## Panduan membaca kode

- `src/main.tsx` memasang React ke elemen `#root` di `index.html`.
- `src/App.tsx` mengelola sesi, navigasi, dan pengambilan data. `src/access.ts` menentukan halaman yang ditampilkan untuk tiap peran.
- `src/api/types.ts` mendefinisikan kolom respons Laravel yang dipakai frontend. Contohnya, `Produk.id` bertipe angka, sedangkan `Role.id` berupa string UUID.
- `src/api/client.ts` mengirim token, menangani respons 401, dan mendukung JSON serta `FormData`. Tipe respons pada `apiFetch<T>` membantu pemeriksaan saat kompilasi. Fungsi ini tidak memvalidasi seluruh isi JSON saat aplikasi berjalan.
- `src/components/` berisi halaman dan komponen React. Gunakan `.tsx` untuk file yang berisi JSX dan `.ts` untuk logika seperti `src/utils/payment.ts`.

## Pemeriksaan sebelum mengirim perubahan

| Perintah | Yang diperiksa |
| --- | --- |
| `npm run typecheck` | Tipe aplikasi, konfigurasi Vite, dan tes |
| `npm run lint` | Aturan Oxlint dan React |
| `npm test` | Akses halaman dan perhitungan pembayaran POS tanpa koneksi backend |
| `npm run build` | Pemeriksaan tipe lalu build produksi ke folder `dist` |
