import type { DashboardData } from '../api/types';
import type { TabId } from '../access';
import { AlertCircle, CalendarClock, Package, ShoppingBag, TrendingUp } from 'lucide-react';
import { formatRp } from '../api/client';

interface Props {
  dashboard: DashboardData | null;
  onNavigate: (tab: TabId) => void;
}

export default function AdminDashboard({ dashboard, onNavigate }: Props) {
  const r = dashboard?.ringkasan;
  const alerts = dashboard?.fefo_alerts || [];
  const trx = dashboard?.transaksi_terbaru || [];

  const stats = [
    {
      label: 'Omzet Hari Ini',
      value: formatRp(r?.omzet_hari_ini || 0),
      sub: `${r?.transaksi_hari_ini || 0} transaksi POS`,
      icon: TrendingUp,
      accent: 'bg-mint',
    },
    {
      label: 'Stok Menipis',
      value: r?.stok_menipis || 0,
      sub: `dari ${r?.total_produk || 0} produk aktif`,
      icon: Package,
      accent: 'bg-amber-50',
      action: () => onNavigate('restock'),
    },
    {
      label: 'Peringatan FEFO (≤30h)',
      value: r?.fefo_alert_count || 0,
      sub: 'batch mendekati kedaluwarsa',
      icon: CalendarClock,
      accent: 'bg-amber-50',
    },
    {
      label: 'Menunggu Approval Pemilik',
      value: (r?.po_menunggu_approval || 0) + (r?.selisih_nota_pending || 0) + (r?.margin_alert_pending || 0),
      sub: `${r?.po_menunggu_approval || 0} PO • ${r?.selisih_nota_pending || 0} Nota • ${r?.margin_alert_pending || 0} Margin`,
      icon: AlertCircle,
      accent: 'bg-mint',
      action: () => onNavigate('restock'),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {stats.map((s, idx) => {
          const Icon = s.icon;
          return (
            <div
              key={idx}
              onClick={s.action}
              className={`bg-ivory border border-border-soft rounded-2xl p-5 flex items-start justify-between ${
                s.action ? 'cursor-pointer hover:border-sage transition' : ''
              }`}
            >
              <div>
                <p className="text-xs font-medium text-ink-muted">{s.label}</p>
                <p className="text-2xl font-bold text-ink mt-1">{s.value}</p>
                <p className="text-xs text-ink-muted mt-1">{s.sub}</p>
              </div>
              <div className={`w-10 h-10 rounded-xl ${s.accent} flex items-center justify-center text-ink`}>
                <Icon className="w-5 h-5" />
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Peringatan FEFO */}
        <div className="bg-ivory border border-border-soft rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-base flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-sage-dark" />
              Peringatan Batch FEFO (≤ 30 Hari)
            </h2>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-mint text-ink font-semibold">
              {alerts.length} Batch
            </span>
          </div>

          {alerts.length === 0 ? (
            <p className="text-sm text-ink-muted py-6 text-center">
              Semua batch stok aman (&gt; 30 hari dari tanggal kedaluwarsa).
            </p>
          ) : (
            <div className="divide-y divide-border-soft">
              {alerts.map((a) => (
                <div key={a.batch_id} className="py-2.5 flex items-center justify-between text-sm">
                  <div>
                    <p className="font-semibold text-ink">{a.produk_nama}</p>
                    <p className="text-xs text-ink-muted">
                      Batch {a.kode_batch} • Sisa {a.jumlah_sisa} • ED {a.tanggal_kadaluwarsa}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-bold px-2.5 py-1 rounded-lg ${
                      a.sisa_hari <= 15
                        ? 'bg-red-100 text-red-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {a.sisa_hari} hari lagi
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Transaksi Terbaru */}
        <div className="bg-ivory border border-border-soft rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-base flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-sage-dark" />
              Transaksi POS Terbaru
            </h2>
            <button
              onClick={() => onNavigate('pos')}
              className="text-xs font-semibold text-sage-dark hover:underline cursor-pointer"
            >
              Buka Kasir →
            </button>
          </div>

          {trx.length === 0 ? (
            <p className="text-sm text-ink-muted py-6 text-center">
              Belum ada transaksi hari ini.
            </p>
          ) : (
            <div className="divide-y divide-border-soft">
              {trx.map((t) => (
                <div key={t.id} className="py-2.5 flex items-center justify-between text-sm">
                  <div>
                    <p className="font-semibold text-ink">{t.kode_transaksi}</p>
                    <p className="text-xs text-ink-muted">
                      Kasir: {t.pengguna?.nama || '-'} • {t.total_item} item • {t.metode_bayar.toUpperCase()}
                    </p>
                  </div>
                  <span className="font-bold text-ink">{formatRp(t.total_bayar)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
