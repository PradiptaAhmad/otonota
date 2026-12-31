import { useState } from 'react';
import { FileText } from 'lucide-react';
import type { OpsiSelisih } from '../api/types';
import { Modal } from '../ui';
import { difference, pending, type Receipt } from './model';
import { Message } from './Orders';
import { money, stamp, useOwner, fillTemplate } from './context';
import { Export, Trace } from './shared';

const options = {
  PARTIAL_CLOSE: 'Terima parsial & tutup PO',
  BACKORDER: 'Tunggu susulan',
  FIND_BACKUP_SUPPLIER: 'Cari pemasok cadangan',
};
const statuses = { MATCHED: 'Cocok', DISCREPANCY: 'Ada selisih', RESOLVED: 'Selesai' };
function Photo({ receipt: r }: { receipt: Receipt }) {
  const [failed, set] = useState(false);
  const url = r.receipt_image_url || (r.foto_nota_path ? '/storage/' + r.foto_nota_path : null);
  return (
    <div>
      <div className="heading mb-3">
        <h3 className="row">
          <FileText />
          Nota pemasok
        </h3>
        {r.confidence != null && <span className="tag">OCR {r.confidence}%</span>}
      </div>
      {url && !failed ? (
        <a href={url} target="_blank" rel="noreferrer">
          <img
            className="rounded-xl w-full"
            src={url}
            onError={() => set(true)}
            alt={'Foto nota ' + r.kode_penerimaan}
          />
        </a>
      ) : (
        <div className="owner-paper">
          <small>{failed ? 'Foto gagal dimuat' : 'Foto tidak tersedia'} · Transkripsi nota</small>
          <strong>{r.pesanan_pembelian?.pemasok?.nama}</strong>
          <p>{r.pesanan_pembelian?.kode_po}</p>
          {r.items.map((i) => (
            <div
              className={'row spread ' + (difference(i)[0] !== 'MATCH' ? 'text-red-800' : '')}
              key={i.id}
            >
              <span>
                {i.jumlah_fisik_nota} × {i.produk?.nama}
              </span>
              <span>{money(i.harga_nota)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
function Audit({ receipt: r, compact = false }: { receipt: Receipt; compact?: boolean }) {
  const { data, demo, run, busy, go } = useOwner();
  const [option, choose] = useState<OpsiSelisih>();
  const [wa, setWa] = useState(false);
  const po = r.pesanan_pembelian;
  const decision = option ?? r.opsi_barang_kurang;
  const msg = fillTemplate(
    data.notifications?.templates.shortage ??
      'Halo {supplier}, berikut selisih {po}.\n{items}\n{action}',
    {
      supplier: po?.pemasok?.nama ?? '',
      po: po?.kode_po ?? '',
      store: data.store?.name ?? '',
      items: r.items
        .filter((i) => difference(i)[0] !== 'MATCH')
        .map(
          (i) =>
            i.produk?.nama +
            ' · pesan ' +
            i.jumlah_po +
            ', terima ' +
            i.jumlah_fisik_nota +
            ', harga nota ' +
            money(i.harga_nota),
        )
        .join('\n'),
      action: decision ? options[decision] : '',
    },
  );
  const shortage = r.items.some((i) => difference(i).includes('SHORTAGE'));
  const status = r.hasil_ekstraksi_ai?.wa_discrepancy_alert;
  async function resolve(choice: OpsiSelisih) {
    if (await run({ type: 'resolve', id: r.id, option: choice })) {
      choose(undefined);
      if (!compact && choice !== 'FIND_BACKUP_SUPPLIER') setWa(true);
    }
  }
  return (
    <article className={compact ? 'owner-block stack' : 'stack'}>
      <div className="heading">
        <div>
          <h3>
            {po?.kode_po} · {po?.pemasok?.nama}
          </h3>
          <small>
            {r.kode_penerimaan} · {r.pengguna?.nama} · {stamp(r.waktu_terima)}
          </small>
        </div>
        {compact ? (
          <button className="link" onClick={() => go('penerimaan', String(r.id))}>
            Lihat nota
          </button>
        ) : (
          <Trace session={r.session_id} />
        )}
      </div>
      <div className={compact ? '' : 'owner-split'}>
        {!compact && <Photo key={r.id} receipt={r} />}
        <div>
          <h3>Perbandingan dengan PO</h3>
          {r.items.map((i) => (
            <div className="owner-diff" key={i.id}>
              <div className="heading">
                <b>{i.produk?.nama}</b>
                <div className="chips">
                  {difference(i).map((flag) => (
                    <span key={flag} className={'tag ' + (flag === 'MATCH' ? '' : 'rose')}>
                      {flag}
                    </span>
                  ))}
                </div>
              </div>
              <small>
                Jumlah {i.jumlah_po} → {i.jumlah_fisik_nota}{' '}
                {i.jumlah_po !== i.jumlah_fisik_nota &&
                  ' · ' +
                    (i.jumlah_po > i.jumlah_fisik_nota ? 'Kurang ' : 'Lebih ') +
                    Math.abs(i.jumlah_po - i.jumlah_fisik_nota)}
              </small>
              <small>
                Harga {money(i.harga_po)} → {money(i.harga_nota)}
              </small>
            </div>
          ))}
        </div>
      </div>
      {status && <small>WhatsApp pemasok · {status.ok ? 'Terkirim' : 'Gagal terkirim'}</small>}
      {r.status_rekonsiliasi === 'DISCREPANCY' && (
        <>
          <p>Keputusan berlaku untuk seluruh nota ini.</p>
          <div className="chips">
            {(Object.keys(options) as OpsiSelisih[])
              .filter((o) => shortage || o === 'PARTIAL_CLOSE')
              .map((o) => (
                <button key={o} disabled={busy} onClick={() => choose(o)}>
                  {shortage ? options[o] : 'Terima & tutup PO'}
                </button>
              ))}
          </div>
        </>
      )}
      {r.opsi_barang_kurang && (
        <div className="row wrap">
          <span className="tag">{options[r.opsi_barang_kurang]}</span>
          {r.opsi_barang_kurang !== 'FIND_BACKUP_SUPPLIER' && (
            <button onClick={() => setWa(true)}>Pesan WhatsApp</button>
          )}
        </div>
      )}
      {!compact && (
        <div>
          <Export
            name={r.kode_penerimaan}
            rows={[
              [
                'Nota',
                'PO',
                'Pemasok',
                'Penerima',
                'Waktu',
                'Produk',
                'Qty PO',
                'Qty fisik',
                'Harga PO',
                'Harga nota',
                'Selisih',
                'Keputusan',
              ],
              ...r.items.map((i) => [
                r.kode_penerimaan,
                po?.kode_po,
                po?.pemasok?.nama,
                r.pengguna?.nama,
                r.waktu_terima,
                i.produk?.nama,
                i.jumlah_po,
                i.jumlah_fisik_nota,
                i.harga_po,
                i.harga_nota,
                difference(i).join(', '),
                r.opsi_barang_kurang,
              ]),
            ]}
          />
        </div>
      )}
      {option && (
        <Modal title={options[option]} close={() => choose(undefined)}>
          <p>
            Konfirmasi keputusan untuk {r.kode_penerimaan} · {po?.pemasok?.nama}.
          </p>
          {option === 'FIND_BACKUP_SUPPLIER' ? (
            <p>
              PO awal akan ditutup.{' '}
              {demo
                ? 'Draf pengganti tetap memerlukan persetujuan.'
                : 'Server akan menampilkan kuotasi cadangan.'}
            </p>
          ) : (
            <p className="owner-note whitespace-pre-wrap">{msg}</p>
          )}
          <button disabled={busy} className="primary" onClick={() => resolve(option)}>
            Konfirmasi keputusan
          </button>
        </Modal>
      )}
      {wa && <Message supplier={po?.pemasok} body={msg} close={() => setWa(false)} />}
    </article>
  );
}
export function Receipts({ queue = false, selectedId }: { queue?: boolean; selectedId?: number }) {
  const { data, section } = useOwner();
  const [id, set] = useState(Number(section));
  const list = queue
    ? pending(data).receipts.filter((r) => !selectedId || r.id === selectedId)
    : data.receipts;
  const selected = list.find((r) => r.id === id) ?? list[0];
  if (!selected) return <p>Belum ada nota untuk diperiksa.</p>;
  if (queue) return list.map((r) => <Audit compact key={r.id} receipt={r} />);
  return (
    <section className="card stack">
      <h2>Penerimaan gudang</h2>
      <div className="chips">
        {list.map((r) => (
          <button
            key={r.id}
            aria-pressed={selected.id === r.id}
            className={selected.id === r.id ? 'primary' : ''}
            onClick={() => set(r.id)}
          >
            {r.kode_penerimaan} · {r.pesanan_pembelian?.pemasok?.nama} ·{' '}
            {statuses[r.status_rekonsiliasi]}
          </button>
        ))}
      </div>
      <Audit key={selected.id} receipt={selected} />
    </section>
  );
}
