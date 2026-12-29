import type { Transaksi } from '../api/types.ts';

interface PaymentInput {
  subtotal: number;
  diskon: number;
  metodeBayar: Transaksi['metode_bayar'];
  bayarTunai: number;
}

export function calculatePayment({ subtotal, diskon, metodeBayar, bayarTunai }: PaymentInput) {
  const afterDiscount = Math.max(0, subtotal - diskon);
  const biayaQris = metodeBayar === 'qris' ? Math.round(afterDiscount * 0.007) : 0;
  const totalBayar = afterDiscount + biayaQris;
  const kembalian = metodeBayar === 'tunai' ? Math.max(0, bayarTunai - totalBayar) : 0;
  return { biayaQris, totalBayar, kembalian };
}
