# Panel pemilik Otonota

Jalankan `npm run dev` dari `frontend/`, lalu pilih **Coba demo pemilik tanpa server** pada halaman masuk. Tombol **Pemilik** di atasnya memakai login Laravel. Simulasi memakai data di memori dan direset saat keluar, memuat ulang, atau memilih **Reset demo**. Aksi di demo tidak memanggil Laravel, agen AI, atau WhatsApp.

Rujukan fitur berasal dari [Notion tim](https://app.notion.com/p/Brainstorming-Ide-GDGoC-IPB-2027-43d34487abea80b3918ce768f6fcb38d) dan [wireframe admin](https://broad-term-0a1b.pradiptaahmad8.workers.dev/). Aplikasi mempertahankan rute hash, gaya Otonota, dan fitur operasional lama.

| Halaman | Data dan tindakan yang memakai Laravel | Bagian yang masih disimulasikan |
| --- | --- | --- |
| Ringkasan dan persetujuan | KPI dan keputusan dari PO, penerimaan dan margin yang dimuat | Riwayat notifikasi pemilik |
| Inventaris | Stok, harga, HPP, batch dan persetujuan harga melalui rekomendasi aktif | Asal PO jika belum ada relasi di respons batch |
| Restok | Rencana, log yang tersimpan, persetujuan dan pembatalan melalui revisi | Progres langkah langsung, revisi jumlah dan pesan khusus sebelum persetujuan |
| Penerimaan | Formulir gudang, foto jika tersedia, perbandingan dan keputusan per nota | Tingkat keyakinan OCR, log per nota dan draf pengganti otomatis. Server saat ini mengembalikan kuotasi cadangan |
| Transaksi | Filter, perincian batch dan HPP satuan saat penjualan | Data demo memakai contoh transaksi |
| Pemasok | Daftar, katalog per produk, nomor WA dan status gateway | Pembuatan pemasok, template pesan dan riwayat pengiriman |
| Pengaturan | Akun staf, izin halaman, integrasi lama, log rencana | Profil dan ambang toko, matriks izin per sumber data, opt-in WA, pemicu, percobaan ulang dan log lintas alur |

## Saat API baru siap

1. Cocokkan DTO respons di [api/types.ts](../api/types.ts) dengan kontrak backend. Model tampilan dan perintah ada di [model.ts](./model.ts). Nilai yang belum tersedia boleh kosong. Jangan isi kekosongan dengan data demo.
2. Tambahkan permintaan sesuai izin ke `loadAll` di [App.tsx](../App.tsx). Petakan hasil melalui `toOwnerData` di [gateway.ts](./gateway.ts). Kosongkan data saat sesi berakhir.
3. Hubungkan perintah di `submitOwnerCommand` melalui `apiFetch`. Aktifkan kontrol terkait di [Orders.tsx](./Orders.tsx) atau [Settings.tsx](./Settings.tsx) setelah server mendukungnya. Pastikan otorisasi pemilik dan validasi nominal juga berlaku di server.
4. Gunakan [demo.ts](./demo.ts) hanya untuk simulasi. Periksa kembali [pengujian panel](../../tests/owner.test.ts), lalu jalankan `npm test`, `npm run lint -- --deny-warnings`, dan `npm run build`.

## Batas integrasi

- Persetujuan PO pada API lama langsung memicu pengiriman WhatsApp dengan template server. Tombol wa.me hanya membuka pesan untuk ditinjau pengguna. Membuka tautan tidak membuktikan pesan terkirim.
- Ringkasan server dapat mencakup lebih banyak data daripada daftar yang dimuat. CSV dibuat dari data yang tersedia di halaman, mengikuti filter aktif. Ekspor log AI pada demo hanya memakai data contoh. Ekspor log produksi memerlukan izin superadmin.
- Checkout web mengirim ID produk tanpa pilihan batch. Selama server memilih batch tertua tanpa menyaring kedaluwarsa, POS web menahan seluruh produk jika ada batch kedaluwarsa yang masih memiliki stok. Periksa ulang kebijakan ini saat server mendukung pemilihan batch yang layak jual.
