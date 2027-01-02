import assert from 'node:assert/strict';
import test from 'node:test';
import { getAllowedTabs, getLandingTab, getRole } from '../src/access.ts';
import type { Pengguna } from '../src/api/types.ts';

const kasir: Pengguna = {
  id: 1,
  nama: 'Demo',
  email: 'demo@example.com',
  aktif: true,
  no_wa: null,
  peran: 'kasir',
  role: null,
};

test('Kasir hanya mendapat akses POS secara default', () => {
  assert.deepEqual(getAllowedTabs(kasir), ['pos']);
});

test('Gudang masuk ke penerimaan dan tidak memiliki akses persetujuan PO secara default', () => {
  const user: Pengguna = { ...kasir, peran: 'gudang' };
  const tabs = getAllowedTabs(user);
  assert.deepEqual(tabs, ['penerimaan', 'kelola-produk', 'pos']);
  assert.equal(getLandingTab(getRole(user), tabs), 'penerimaan');
});

test('Pemilik dapat membuka semua halaman walau grants terbatas', () => {
  const user = { ...kasir, role: { id: '1', nama: 'Pemilik', grants: 'pos' } };
  assert.deepEqual(getAllowedTabs(user), [
    'pos', 'dashboard', 'restock', 'penerimaan', 'kelola-produk', 'margin', 'pegawai',
  ]);
});

test('Role khusus menggunakan izin pertama saat halaman default tidak tersedia', () => {
  const user = { ...kasir, role: { id: '2', nama: 'Supervisor', grants: ' margin, , dashboard ' } };
  const tabs = getAllowedTabs(user);
  assert.deepEqual(tabs, ['margin', 'dashboard']);
  assert.equal(getLandingTab(getRole(user), tabs), 'margin');
});
