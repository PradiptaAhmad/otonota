import { useState } from 'react';
import { Modal, Field } from '../ui';
import { wibDate } from '../utils/time';
import { stamp, useOwner, money } from './context';
import { Table, SearchBox, Export } from './shared';
import type { Transaksi } from '../api/types';
export function Sales() {
  const { data } = useOwner();
  const [query, set] = useState('');
  const [from, start] = useState(''),
    [to, end] = useState('');
  const [sale, open] = useState<Transaksi>();
  const rows = data.sales.filter(
    (t) =>
      [t.kode_transaksi, t.pengguna?.nama, t.metode_bayar]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()) &&
      (!from || wibDate(t.waktu_transaksi) >= from) &&
      (!to || wibDate(t.waktu_transaksi) <= to),
  );
  return (
    <section className="card stack">
      <div className="heading">
        <div>
          <h2>Penjualan terbaru</h2>
          <small>
            Hanya baca · {rows.length} dari {data.sales.length} transaksi yang dimuat
          </small>
        </div>
        <Export
          name="rekap-penjualan-hpp"
          rows={[
            [
              'Invoice',
              'Waktu WIB',
              'Kasir',
              'Status',
              'Produk',
              'Batch',
              'Jumlah',
              'Harga',
              'HPP satuan',
              'Subtotal',
              'Diskon transaksi',
              'Total transaksi',
            ],
            ...rows.flatMap((t) =>
              (t.items?.length ? t.items : [null]).map((i) => [
                t.kode_transaksi,
                stamp(t.waktu_transaksi),
                t.pengguna?.nama,
                t.status_pembayaran,
                i?.produk?.nama,
                i?.batch_stok?.kode_batch,
                i?.jumlah,
                i?.harga_satuan,
                i?.hpp_satuan,
                i?.subtotal,
                t.diskon,
                t.total_bayar,
              ]),
            ),
          ]}
        />
      </div>
      <SearchBox value={query} set={set} label="Cari nomor transaksi, kasir, atau metode bayar" />
      <div className="row wrap">
        <Field label="Mulai" type="date" value={from} max={to} onChange={(e) => start(e.target.value)} />
        <Field label="Sampai" type="date" min={from} value={to} onChange={(e) => end(e.target.value)} />
        {(from || to) && (
          <button
            className="link"
            onClick={() => {
              start('');
              end('');
            }}
          >
            Semua tanggal
          </button>
        )}
      </div>
      <Table head={['No. transaksi', 'Kasir', 'Waktu', 'Pembayaran', 'Total', 'Detail']}>
        {rows.map((t) => (
          <tr key={t.id}>
            <td>
              <b>{t.kode_transaksi}</b>
              <small>{t.total_item} item</small>
            </td>
            <td>{t.pengguna?.nama}</td>
            <td>{stamp(t.waktu_transaksi)}</td>
            <td>
              {t.metode_bayar} · {t.status_pembayaran === 'paid' ? 'Lunas' : t.status_pembayaran}
            </td>
            <td>{money(t.total_bayar)}</td>
            <td>
              <button className="sm" onClick={() => open(t)}>
                Lihat batch FEFO
              </button>
            </td>
          </tr>
        ))}
      </Table>
      {!rows.length && <p>Tidak ada transaksi yang sesuai.</p>}
      {sale && (
        <Modal title={sale.kode_transaksi} close={() => open(undefined)}>
          <p>
            {sale.pengguna?.nama} · {stamp(sale.waktu_transaksi)}
          </p>
          {sale.items?.map((i) => (
            <div className="owner-block" key={i.id}>
              <div className="heading">
                <b>
                  {i.produk?.nama} × {i.jumlah}
                </b>
                <b>{money(i.subtotal)}</b>
              </div>
              <p>
                Batch {i.batch_stok?.kode_batch ?? '—'} · ED{' '}
                {i.batch_stok?.tanggal_kadaluwarsa?.slice(0, 10) ?? '—'}
              </p>
              <small>
                Harga {money(i.harga_satuan)} · HPP saat terjual {money(i.hpp_satuan)} per unit
              </small>
            </div>
          ))}
          {!sale.items?.length && <p>Rincian item belum tersedia.</p>}
          {!!sale.diskon && <p>Diskon {money(sale.diskon)}</p>}
          {!!sale.biaya_admin && <p>Biaya admin {money(sale.biaya_admin)}</p>}
          <div className="heading">
            <b>Total bayar</b>
            <b>{money(sale.total_bayar)}</b>
          </div>
        </Modal>
      )}
    </section>
  );
}
