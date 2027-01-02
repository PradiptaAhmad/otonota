import { useState } from 'react';
import type { RekomendasiHarga } from '../api/types';
import { Field, Modal } from '../ui';
import { wibDate } from '../utils/time';
import { batchState } from '../utils/fefo';
import { pending } from './model';
import { useOwner, money } from './context';
import { Table, Tabs, SearchBox, Export } from './shared';

function Price({ alert: m }: { alert: RekomendasiHarga }) {
  const { run, busy } = useOwner();
  const [price, set] = useState(String(m.harga_jual_disarankan));
  const [confirm, show] = useState<'approve' | 'reject'>();
  const valid = Number.isSafeInteger(Number(price)) && Number(price) >= 100;
  const margin = valid ? (1 - m.hpp_baru / Number(price)) * 100 : 0;
  return (
    <article className="owner-block stack">
      <div className="heading">
        <b>{m.produk?.nama}</b>
        <span className="tag amber">
          Margin {m.margin_saat_ini_persen}% · Min. {m.margin_minimum_persen}%
        </span>
      </div>
      <p>
        HPP {money(m.hpp_lama)} → {money(m.hpp_baru)} · Harga sekarang {money(m.harga_jual_lama)}
      </p>
      {m.status === 'PENDING_APPROVAL' ? (
        <div className="row wrap">
          <Field
            label="Usulan harga jual (Rp)"
            type="number"
            min={100}
            value={price}
            onChange={(e) => set(e.target.value)}
          />
          <div className="flex-1">
            {valid ? (
              <small>
                Margin baru {margin.toFixed(1)}%{' '}
                {margin < m.margin_minimum_persen ? '· Masih di bawah batas' : ''}
              </small>
            ) : (
              <small>Masukkan harga minimal Rp 100.</small>
            )}
          </div>
          <button className="danger" disabled={busy} onClick={() => show('reject')}>
            Tolak
          </button>
          <button className="primary" disabled={busy || !valid} onClick={() => show('approve')}>
            Terapkan harga
          </button>
        </div>
      ) : (
        <small>
          {m.status === 'APPROVED' ? 'Disetujui' : 'Ditolak'} · {money(m.harga_jual_disarankan)}
        </small>
      )}
      {confirm && (
        <Modal
          title={confirm === 'approve' ? 'Ubah harga di kasir?' : 'Tolak usulan harga?'}
          close={() => show(undefined)}
        >
          <p>
            {m.produk?.nama} ·{' '}
            {confirm === 'approve'
              ? money(m.harga_jual_lama) + ' → ' + money(Number(price))
              : 'Harga saat ini tetap berlaku.'}
          </p>
          <button
            className="primary"
            disabled={busy}
            onClick={async () => {
              if (
                await run({
                  type: 'price',
                  id: m.id,
                  price: confirm === 'reject' ? null : Number(price),
                })
              )
                show(undefined);
            }}
          >
            Konfirmasi
          </button>
        </Modal>
      )}
    </article>
  );
}
export function Prices({ all = false, selected }: { all?: boolean; selected?: number }) {
  const { data } = useOwner();
  const list = all ? data.margins : pending(data).margins.filter((m) => !selected || m.id === selected);
  return list.length ? (
    list.map((m) => <Price key={m.id} alert={m} />)
  ) : (
    <p>Tidak ada usulan harga yang menunggu.</p>
  );
}
export function Inventory({ batches }: { batches: boolean }) {
  const { data, section } = useOwner();
  const [query, set] = useState('');
  const [filter, select] = useState(section === 'low' ? 'low' : 'all');
  const [alert, open] = useState<RekomendasiHarga>();
  const [today] = useState(() => wibDate(Date.now()));
  const match = (...s: string[]) => s.join(' ').toLowerCase().includes(query.trim().toLowerCase());
  const products = data.products.filter(
    (p) => match(p.nama, p.kode_barcode) && (filter !== 'low' || p.stok_menipis),
  );
  const batchRows = data.products
    .flatMap((p) => p.batches.map((b) => ({ p, b, status: batchState(b, today) })))
    .filter(
      ({ p, b, status }) =>
        match(p.nama, p.kode_barcode, b.kode_batch, b.kode_po ?? '') &&
        (filter === 'all' || filter === status),
    )
    .sort((a, b) =>
      (a.b.tanggal_kadaluwarsa ?? '9999').localeCompare(b.b.tanggal_kadaluwarsa ?? '9999'),
    );
  const active = pending(data).margins;
  return (
    <section className="card stack">
      <div className="heading">
        <h2>{batches ? 'Stok per kiriman' : 'Produk & margin'}</h2>
        {batches ? (
          <Export
            name="stok-fefo"
            rows={[
              ['Batch', 'Produk', 'PO', 'Sisa', 'Awal', 'Kedaluwarsa', 'Status'],
              ...batchRows.map(({ p, b, status }) => [
                b.kode_batch,
                p.nama,
                b.kode_po,
                b.jumlah_sisa,
                b.jumlah_awal,
                b.tanggal_kadaluwarsa,
                status,
              ]),
            ]}
          />
        ) : (
          <span className="tag">{products.length} produk</span>
        )}
      </div>
      <SearchBox
        value={query}
        set={set}
        label={batches ? 'Cari produk, barcode, batch, atau PO' : 'Cari produk atau barcode'}
      />
      <Tabs
        select={select}
        value={filter}
        choices={
          batches
            ? { all: 'Semua batch', Segera: '≤ 30 hari', Kedaluwarsa: 'Kedaluwarsa' }
            : { all: 'Semua produk', low: 'Stok menipis' }
        }
      />
      {batches ? (
        <Table head={['Kode batch', 'Produk', 'Asal PO', 'Sisa / awal', 'Kedaluwarsa', 'Status FEFO']}>
          {batchRows.map(({ p, b, status }) => (
            <tr key={b.id}>
              <td>{b.kode_batch}</td>
              <td>{p.nama}</td>
              <td>{b.kode_po ?? '—'}</td>
              <td>
                {b.jumlah_sisa} / {b.jumlah_awal ?? '—'} {p.satuan}
              </td>
              <td>{b.tanggal_kadaluwarsa?.slice(0, 10) ?? '—'}</td>
              <td>
                <span
                  className={
                    'tag ' + (status === 'Kedaluwarsa' ? 'rose' : status === 'Segera' ? 'amber' : '')
                  }
                >
                  {status === 'Segera'
                    ? 'H−' +
                      (Date.parse(b.tanggal_kadaluwarsa!.slice(0, 10)) - Date.parse(today)) / 86400000
                    : status === 'Kedaluwarsa'
                      ? 'Kedaluwarsa · POS terkunci'
                      : status}
                </span>
              </td>
            </tr>
          ))}
        </Table>
      ) : (
        <Table
          head={['Produk / barcode', 'Stok / min.', 'HPP bergerak', 'Harga jual', 'Margin', 'Aksi']}
        >
          {products.map((p) => {
            const margin =
              p.hpp_rata_rata != null && p.harga_jual > 0
                ? (1 - p.hpp_rata_rata / p.harga_jual) * 100
                : null;
            const min = p.margin_minimum_persen ?? data.store?.default_min_margin_pct;
            const m = active.find((m) => m.produk_id === p.id);
            return (
              <tr key={p.id}>
                <td>
                  <b>{p.nama}</b>
                  <small>{p.kode_barcode}</small>
                </td>
                <td>
                  <span className={p.stok_menipis ? 'tag amber' : ''}>
                    {p.total_stok} / {p.stok_minimum} {p.satuan}
                  </span>
                </td>
                <td>{money(p.hpp_rata_rata)}</td>
                <td>{money(p.harga_jual)}</td>
                <td>
                  <span className={margin != null && min != null && margin < min ? 'tag rose' : ''}>
                    {margin == null ? '—' : margin.toFixed(1) + '%'}
                  </span>
                  {min != null && <small>Min. {min}%</small>}
                </td>
                <td>
                  {m ? (
                    <button className="sm" onClick={() => open(m)}>
                      Pulihkan margin
                    </button>
                  ) : (
                    '—'
                  )}
                </td>
              </tr>
            );
          })}
        </Table>
      )}
      {!(batches ? batchRows : products).length && <p>Tidak ada data yang cocok.</p>}
      {alert && active.some((a) => a.id === alert.id) && (
        <Modal title="Pulihkan margin" close={() => open(undefined)}>
          <Price alert={alert} />
        </Modal>
      )}
    </section>
  );
}
