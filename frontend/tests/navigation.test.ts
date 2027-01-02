import assert from 'node:assert/strict';
import test from 'node:test';
import { menuFor } from '../src/components/navigation.ts';

function pages(grants: string[]) {
  return menuFor(grants).map((entry) => entry.id);
}

test('Kasir dan gudang tidak mendapatkan menu tambahan dari dashboard pemilik', () => {
  assert.deepEqual(pages(['pos']), ['pos']);
  assert.deepEqual(pages(['penerimaan', 'kelola-produk', 'pos']), ['kelola-produk', 'pos', 'penerimaan']);
});

test('Riwayat transaksi membutuhkan izin dashboard dan POS', () => {
  assert.equal(pages(['dashboard']).includes('transaksi'), false);
  assert.equal(pages(['dashboard', 'pos']).includes('transaksi'), true);
});

test('Pengaturan mengikuti izin margin dan persetujuan mengikuti izin pengadaan', () => {
  assert.deepEqual(pages(['margin']), ['margin', 'pengaturan']);
  assert.deepEqual(pages(['dashboard', 'restock']), ['dashboard', 'restock', 'persetujuan']);
});
