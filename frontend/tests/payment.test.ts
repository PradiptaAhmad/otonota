import assert from 'node:assert/strict';
import test from 'node:test';
import { calculatePayment } from '../src/utils/payment.ts';

test('Pembayaran tunai hanya mengenakan subtotal setelah diskon', () => {
  const result = calculatePayment({ subtotal: 20000, diskon: 500, bayarTunai: 50000 });
  assert.deepEqual(result, { totalBayar: 19500, kembalian: 30500 });
});

test('Uang pas dan uang kurang tidak menghasilkan kembalian negatif', () => {
  for (const bayarTunai of [9999, 10000]) {
    const result = calculatePayment({ subtotal: 10000, diskon: 0, bayarTunai });
    assert.deepEqual(result, { totalBayar: 10000, kembalian: 0 });
  }
});

test('Diskon sebesar atau melebihi subtotal menghasilkan tagihan nol', () => {
  for (const diskon of [10000, 10001]) {
    const result = calculatePayment({ subtotal: 10000, diskon, bayarTunai: 0 });
    assert.deepEqual(result, { totalBayar: 0, kembalian: 0 });
  }
});
