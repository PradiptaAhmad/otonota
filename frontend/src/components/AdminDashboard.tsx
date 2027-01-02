import { SalesChart } from './SalesChart';
import { Stat, Tile, Label } from '../ui';
import { useState } from 'react';
import {
  Wallet,
  ChartNoAxesCombined,
  PackageOpen,
  CalendarClock,
  ArrowRight,
  ChevronRight,
  ShoppingCart,
  PackageCheck,
  BadgePercent,
  Clock,
  ReceiptText,
  Search,
} from 'lucide-react';
import { formatRp } from '../api/client';

import { wibDate } from '../utils/time';

import type { LucideIcon } from 'lucide-react';
import type { DashboardData, Produk, Transaksi } from '../api/types';
import type { PageId } from './navigation';

export type Pending = ['restock' | 'penerimaan' | 'margin', string, number];
interface DashboardProps {
  dashboard: DashboardData | null;
  products: Produk[];
  sales: Transaksi[] | null;
  pending: Pending[];
  allowedTabs: string[];
  onNavigate: (page: PageId, section?: string) => void;
  approvalPanel?: React.ReactNode;
}

const fmt = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  timeZone: 'Asia/Jakarta',
});
function Chart({ sales }: { sales: Transaksi[] }) {
  const [now] = useState(Date.now);
  const series = Array.from({ length: 7 }, (_, day) => {
    const instant = now + (day - 6) * 86_400_000;
    const key = wibDate(instant);
    const rows = sales.filter(
      (s) =>
        wibDate(s.waktu_transaksi) === key &&
        ['paid', 'capture', 'settlement'].includes(s.status_pembayaran),
    );
    return {
      label: fmt.format(instant),
      count: rows.length,
      revenue: rows.reduce((total, s) => total + Number(s.total_bayar), 0),
    };
  });
  return (
    <SalesChart series={series} currency={formatRp}>
      <small className="mt-3">
        Grafik hanya menghitung pembayaran lunas dari {sales.length} transaksi terakhir.
      </small>
    </SalesChart>
  );
}

function Recent({ rows }: { rows: Transaksi[] }) {
  if (!rows.length) return <p className="py-5">Tidak ada transaksi yang sesuai.</p>;
  return rows.map((t) => (
    <details key={t.id} className="sale">
      <summary className="line">
        <span className="tile">
          <ReceiptText size={18} />
        </span>
        <div className="flex-1">
          <b>{t.kode_transaksi}</b>
          <small>
            {t.pengguna?.nama} · {t.total_item} item · {t.metode_bayar?.toUpperCase()}
          </small>
        </div>
        <b>{formatRp(t.total_bayar)}</b>
        <ChevronRight size={17} />
      </summary>
      <div className="note p-4 rounded-xl">
        <p>
          {new Date(t.waktu_transaksi).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB ·{' '}
          {t.status_pembayaran === 'paid' ? 'Lunas' : t.status_pembayaran}
        </p>
        {t.items?.map((i) => (
          <div className="row spread mt-2" key={i.id}>
            <span>
              {i.produk?.nama} × {i.jumlah}
            </span>
            <b>{formatRp(i.subtotal)}</b>
          </div>
        ))}
        {Number(t.diskon) > 0 && <small>Diskon {formatRp(t.diskon)}</small>}
        {Number(t.biaya_admin) > 0 && <small>Biaya admin {formatRp(t.biaya_admin)}</small>}
      </div>
    </details>
  ));
}

export function Transactions({ sales, dashboard }: DashboardProps) {
  const [query, setQuery] = useState('');
  const rows = sales || dashboard?.transaksi_terbaru || [];
  return (
    <section className="card stack">
      <div className="heading">
        <h2>Penjualan terbaru</h2>
        <span className="tag">{rows.length} transaksi</span>
      </div>
      <div className="search">
        <Search size={20} />
        <input
          aria-label="Cari transaksi"
          placeholder="Cari nomor transaksi, kasir, atau metode bayar"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div>
        <Recent
          rows={rows.filter((t) =>
            [t.kode_transaksi, t.pengguna?.nama, t.metode_bayar]
              .join(' ')
              .toLowerCase()
              .includes(query.trim().toLowerCase()),
          )}
        />
      </div>
    </section>
  );
}

export function Approvals({
  pending,
  dashboard,
  allowedTabs,
  onNavigate,
  compactView = false,
}: DashboardProps & { compactView?: boolean }) {
  const r = dashboard?.ringkasan;
  const icons = { restock: ShoppingCart, penerimaan: PackageCheck, margin: BadgePercent };
  const total = pending.reduce((n, p) => n + Number(p[2]), 0);
  const rows: [Pending[0], string, string][] = pending.map(([id, label, count]) => [
    id,
    label,
    count + ' menunggu keputusan',
  ]);
  if (compactView && r && r.stok_menipis > 0 && allowedTabs.includes('restock'))
    rows.unshift(['restock', 'Rencanakan restok', r.stok_menipis + ' produk menipis']);
  return (
    <section className="card">
      <div className="row spread mb-2 wrap">
        <h2>
          Perlu persetujuan <span className="tag amber">{total}</span>
        </h2>
        {compactView && allowedTabs.some((g) => Object.hasOwn(icons, g)) && (
          <button className="link" onClick={() => onNavigate('persetujuan')}>
            Semua <ArrowRight />
          </button>
        )}
      </div>
      {rows.map(([id, label, sub]) => {
        const Icon = icons[id];
        return (
          <button className="line" key={label} onClick={() => onNavigate(id)}>
            <Tile i={Icon} c={id === 'penerimaan' ? 'rose' : id === 'margin' ? 'amber' : ''} />
            <Label title={label} sub={sub} />
            <ChevronRight />
          </button>
        );
      })}
      {!total && <p className="py-4">Tidak ada persetujuan yang tertunda.</p>}
    </section>
  );
}

export default function AdminDashboard(props: DashboardProps) {
  const { dashboard, products, sales, allowedTabs, onNavigate } = props;
  if (!dashboard) return <p role="status">Ringkasan belum tersedia.</p>;
  const r = dashboard.ringkasan;
  const expired = dashboard.fefo_alerts?.filter((a) => a.sisa_hari < 0).length ?? 0;
  const salesLink = allowedTabs.includes('pos') ? () => onNavigate('transaksi') : undefined;
  const inventory = allowedTabs.includes('kelola-produk');
  const stockLink = inventory ? () => onNavigate('kelola-produk', 'low') : undefined;
  const stats: [string, string | number, string, LucideIcon, string, (() => void) | undefined][] = [
    [
      'Omzet hari ini',
      formatRp(r.omzet_hari_ini),
      r.transaksi_hari_ini + ' transaksi tercatat',
      Wallet,
      '',
      salesLink,
    ],
    props.approvalPanel
      ? [
          'Perlu persetujuan',
          props.pending.reduce((sum, [, , n]) => sum + Number(n), 0) + ' aksi',
          'Pesanan, nota & margin',
          ShoppingCart,
          '',
          () => onNavigate('persetujuan'),
        ]
      : ['Transaksi', r.transaksi_hari_ini, 'Hari ini', ChartNoAxesCombined, '', salesLink],
    [
      'Stok menipis',
      r.stok_menipis + ' produk',
      'Dari ' + r.total_produk + ' produk aktif',
      PackageOpen,
      'amber',
      stockLink,
    ],
    [
      'Peringatan FEFO',
      r.fefo_alert_count + ' batch',
      expired ? 'Termasuk ' + expired + ' kedaluwarsa' : 'Dalam 30 hari ke depan',
      CalendarClock,
      'rose',
      inventory ? () => onNavigate('kelola-produk', 'batches') : undefined,
    ],
  ];
  const low = products.filter((p) => p.stok_menipis).sort((a, b) => a.total_stok - b.total_stok);
  return (
    <>
      <div className="stats">
        {stats.map(([label, value, sub, Icon, tone, onClick]) => (
          <Stat
            key={label}
            label={label}
            value={value}
            sub={sub}
            icon={Icon}
            tone={tone}
            onClick={onClick}
          />
        ))}
      </div>
      <div className="duo home">
        {sales?.length ? (
          <Chart sales={sales} />
        ) : (
          <section className="card">
            <h2>Tren penjualan</h2>
            <p className="py-5">
              {sales
                ? 'Grafik akan muncul setelah transaksi pertama.'
                : 'Data untuk grafik belum tersedia.'}
            </p>
          </section>
        )}
        {props.approvalPanel ?? <Approvals {...props} compactView />}
      </div>
      {(inventory || products.length > 0) && (
        <section className="card">
          <div className="row spread wrap mb-4">
            <h2>Prioritas restok</h2>
            {inventory && (
              <button className="link" onClick={() => onNavigate('kelola-produk')}>
                Lihat inventaris <ArrowRight />
              </button>
            )}
          </div>
          {low.length === 0 ? (
            <p>Tidak ada produk di bawah batas stok.</p>
          ) : (
            <>
              <div className="table-head priority">
                <span>Produk</span>
                <span>Stok tersedia</span>
                <span>Terjual per hari</span>
                <span>Perkiraan habis</span>
                <span>Stok minimum</span>
              </div>
              {low.map((p) => {
                const days = p.kecepatan_jual_harian > 0 ? p.total_stok / p.kecepatan_jual_harian : null;
                return (
                  <div key={p.id} className="oto-row priority">
                    <span className="row">
                      {p.gambar_url && <img className="pic" src={p.gambar_url} alt="" />}
                      {p.nama}
                    </span>
                    <span>
                      {p.total_stok} {p.satuan}
                    </span>
                    <span>
                      {Number(p.kecepatan_jual_harian || 0)} {p.satuan}
                    </span>
                    <span className={'tag ' + (days !== null && days <= 1 ? 'rose' : 'amber')}>
                      <Clock size={14} />
                      {!Number(p.total_stok)
                        ? 'Habis'
                        : days === null
                          ? 'Belum pasti'
                          : days < 1
                            ? Math.ceil(days * 24) + ' jam'
                            : Math.ceil(days) + ' hari'}
                    </span>
                    <span>
                      {p.stok_minimum} {p.satuan}
                    </span>
                  </div>
                );
              })}
            </>
          )}
        </section>
      )}
      <div className="duo">
        <section className="card">
          <h2 className="mb-3">Peringatan kedaluwarsa</h2>
          {!dashboard.fefo_alerts?.length && <p>Tidak ada batch yang mendekati kedaluwarsa.</p>}
          {dashboard.fefo_alerts?.map((a) => (
            <div className="line" key={a.batch_id}>
              <div className="flex-1">
                <b>{a.produk_nama}</b>
                <small>
                  {a.kode_batch} · Sisa {a.jumlah_sisa} · {a.tanggal_kadaluwarsa}
                </small>
              </div>
              <span className={'tag ' + (a.sisa_hari <= 15 ? 'rose' : 'amber')}>
                {a.sisa_hari < 0
                  ? 'Kedaluwarsa'
                  : a.sisa_hari === 0
                    ? 'Hari ini'
                    : a.sisa_hari + ' hari lagi'}
              </span>
            </div>
          ))}
        </section>
        <section className="card">
          <div className="row spread wrap">
            <h2>Transaksi terbaru</h2>
            {allowedTabs.includes('pos') && (
              <button className="link" onClick={() => onNavigate('transaksi')}>
                Semua <ArrowRight />
              </button>
            )}
          </div>
          <Recent rows={(sales || dashboard.transaksi_terbaru || []).slice(0, 5)} />
        </section>
      </div>
    </>
  );
}
