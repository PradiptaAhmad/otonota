import assert from 'node:assert/strict';
import test from 'node:test';
import { calculatePayment } from '../src/utils/payment.ts';

test('Tunai menghitung kembalian setelah diskon tanpa biaya QRIS', () => {
  const result = calculatePayment({ subtotal: 20000, diskon: 500, metodeBayar: 'tunai', bayarTunai: 50000 });
  assert.deepEqual(result, { biayaQris: 0, totalBayar: 19500, kembalian: 30500 });
});

test('Biaya QRIS 0,7% dibulatkan ke rupiah terdekat setelah diskon', () => {
  const payment = { subtotal: 20000, metodeBayar: 'qris', bayarTunai: 0 } as const;
  assert.equal(calculatePayment({ ...payment, diskon: 501 }).biayaQris, 136);
  assert.deepEqual(calculatePayment({ ...payment, diskon: 500 }), {
    biayaQris: 137, totalBayar: 19637, kembalian: 0,
  });
});

test('Diskon sebesar atau melebihi subtotal menghasilkan tagihan nol', () => {
  for (const diskon of [10000, 10001]) {
    const result = calculatePayment({ subtotal: 10000, diskon, metodeBayar: 'qris', bayarTunai: 0 });
    assert.deepEqual(result, { biayaQris: 0, totalBayar: 0, kembalian: 0 });
  }
});
