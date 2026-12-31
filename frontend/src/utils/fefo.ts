import type { Produk } from '../api/types.ts';
import { wibDate } from './time.ts';
type Batch = Produk['batches'][number];
export function batchState(batch: Batch, today: string) {
  const date = batch.tanggal_kadaluwarsa?.slice(0, 10);
  if (batch.jumlah_sisa <= 0) return 'Habis';
  if (!date) return 'Tanpa tanggal';
  const days = (Date.parse(date) - Date.parse(today)) / 86400000;
  if (!Number.isFinite(days)) return 'Tanpa tanggal';
  return days < 0 ? 'Kedaluwarsa' : days <= 30 ? 'Segera' : 'Aktif';
}

// Checkout menerima ID produk saja. FEFO server memilih batch tertua lebih dulu.
export function hasExpiredStock(product: Produk, today = wibDate(Date.now())) {
  return product.batches.some((b) => batchState(b, today) === 'Kedaluwarsa');
}
