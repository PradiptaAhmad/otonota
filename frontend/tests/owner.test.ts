import assert from 'node:assert/strict';
import test from 'node:test';
import { demoData, simulate } from '../src/owner/demo.ts';
import { demoSummary, difference, orderCheck, pending, poTotal } from '../src/owner/model.ts';
import { batchState, hasExpiredStock } from '../src/utils/fefo.ts';
import { menuFor } from '../src/components/navigation.ts';

test('Menu pemasok hanya untuk pemilik dengan izin margin', () => {
  assert.equal(
    menuFor(['margin']).some((t) => t.id === 'pemasok'),
    false,
  );
  assert.equal(
    menuFor(['margin'], true).some((t) => t.id === 'pemasok'),
    true,
  );
  assert.equal(
    menuFor(['pos'], true).some((t) => t.id === 'pemasok'),
    false,
  );
});

test('FEFO membedakan H-30, hari ini, kedaluwarsa, dan batch habis', () => {
  const p = demoData().products[0];
  const b = { ...p.batches[0], tanggal_kadaluwarsa: '2027-01-31T00:00:00Z' };
  assert.equal(batchState(b, '2026-12-31'), 'Aktif');
  assert.equal(batchState(b, '2027-01-01'), 'Segera');
  assert.equal(batchState(b, '2027-01-31'), 'Segera');
  assert.equal(batchState(b, '2027-02-01'), 'Kedaluwarsa');
  assert.equal(batchState({ ...b, tanggal_kadaluwarsa: null }, '2027-02-01'), 'Tanpa tanggal');
  const mixed = { ...p, batches: [b, { ...b, tanggal_kadaluwarsa: '2027-12-31' }] };
  assert.ok(hasExpiredStock(mixed, '2027-02-01'));
  b.jumlah_sisa = 0;
  assert.equal(hasExpiredStock(mixed, '2027-02-01'), false);
});

test('Total satu rencana mencakup ongkir dan revisi dari setiap pemasok', () => {
  const d = demoData(),
    [first, second] = pending(d).orders;
  const edits = { [first.id]: { [first.items[0].id]: 24 }, [second.id]: { [second.items[0].id]: 28 } };
  const expected = poTotal(first, edits[first.id]) + poTotal(second, edits[second.id]);
  assert.equal(orderCheck(d, first, edits[first.id], edits).combined, expected);
  assert.equal(orderCheck(d, second, edits[second.id], edits).combined, expected);
  const command = {
    type: 'order',
    id: first.id,
    decision: 'approve',
    quantities: edits[first.id],
    message: 'Draf pemilik',
  } as const;
  for (const bad of [0, 1, 30.5, 999999]) {
    assert.throws(() =>
      simulate(d, { ...command, quantities: { [first.items[0].id]: bad } }, Date.now()),
    );
  }
  const copy = simulate(d, command, Date.now());
  assert.equal(copy.orders[0].wa_draft, 'Draf pemilik');
  assert.equal(copy.orders[0].status, 'APPROVED');
  assert.equal(copy.orders[0].total_biaya, poTotal(first, edits[first.id]));
  assert.equal(first.status, 'PENDING_APPROVAL');
  assert.throws(() => simulate(copy, command, Date.now()));
});

test('Audit membedakan empat hasil serta kombinasi selisih harga dan jumlah', () => {
  const d = demoData(),
    items = d.receipts[0].items;
  assert.deepEqual(items.map(difference), [['SHORTAGE'], ['PRICE_MISMATCH'], ['OVERAGE'], ['MATCH']]);
  assert.deepEqual(difference({ ...items[0], harga_nota: 1 }), ['SHORTAGE', 'PRICE_MISMATCH']);
  for (const option of ['PARTIAL_CLOSE', 'BACKORDER', 'FIND_BACKUP_SUPPLIER'] as const) {
    const next = simulate(d, { type: 'resolve', id: 1, option }, Date.now());
    assert.equal(pending(next).receipts.length, 0);
    assert.equal(
      next.orders.find((o) => o.id === 88)?.status,
      option === 'BACKORDER' ? 'BACKORDER' : 'COMPLETED',
    );
    if (option === 'FIND_BACKUP_SUPPLIER') {
      assert.equal(next.orders[0].status, 'PENDING_APPROVAL');
      assert.notEqual(next.orders[0].pemasok?.id, d.receipts[0].pesanan_pembelian?.pemasok?.id);
      assert.equal(next.orders[0].items[0].jumlah_dipesan, 6);
    }
  }
});

test('Keputusan margin memperbarui katalog tanpa mengubah transaksi lama', () => {
  const d = demoData();
  const copy = simulate(d, { type: 'price', id: 1, price: 38000 }, Date.now());
  assert.equal(copy.products[0].harga_jual, 38000);
  assert.deepEqual(copy.sales, d.sales);
  assert.equal(demoSummary(copy, Date.now()).ringkasan.margin_alert_pending, 0);
  assert.equal(
    simulate(d, { type: 'price', id: 1, price: null }, Date.now()).products[0].harga_jual,
    d.products[0].harga_jual,
  );
});

test('Simulasi restok menghormati anggaran, batas minimum dan opt-in pemilik', () => {
  const d = demoData();
  const command = { type: 'plan', budget: 50000, note: '' } as const;
  assert.throws(() => simulate(d, command, Date.now()));
  d.notifications!.enabled.po = false;
  const next = simulate(d, { ...command, budget: 1000000 }, Date.now());
  const drafts = next.orders.filter(
    (p) => p.rencana_restock?.kode_rencana === next.plans[0].kode_rencana,
  );
  assert.ok(drafts.length);
  assert.ok(drafts.every((p) => p.items.every((i) => i.jumlah_dipesan >= i.moq!)));
  assert.ok(drafts.reduce((s, p) => s + p.total_biaya, 0) <= 1000000);
  assert.deepEqual(next.messages, d.messages);
});
