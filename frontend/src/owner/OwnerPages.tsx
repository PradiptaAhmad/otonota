import { useRef, useState, type ReactNode, type ComponentProps } from 'react';
import { ArrowRight, ClipboardCheck, FlaskConical } from 'lucide-react';
import { Modal } from '../ui';
import { errorMessage } from '../api/client';
import AdminDashboard from '../components/AdminDashboard';
import { pending, type OwnerData, type Command } from './model';
import { simulate } from './demo';
import { submitOwnerCommand } from './gateway';
import { useOwner, OwnerContext, money } from './context';
import { Activity, Tabs } from './shared';
import { Inventory, Prices } from './Inventory';
import { Orders, Planner } from './Orders';
import { Receipts } from './Receipts';
import { Sales } from './Sales';
import { Messages, Suppliers, StoreSettings, NotificationsPanel, Staff, Roles } from './Settings';
import './owner.css';

function Queue({ compact = false }: { compact?: boolean }) {
  const { data, go, section, demo } = useOwner();
  const { orders, receipts, margins } = pending(data);
  const [tab, select] = useState(
    section || (orders.length ? 'po' : receipts.length ? 'shortage' : margins.length ? 'margin' : 'po'),
  );
  const [selected, show] = useState<number>();
  const content =
    tab === 'po' ? (
      <Orders queue selected={selected} />
    ) : tab === 'shortage' ? (
      <Receipts queue selectedId={selected} />
    ) : (
      <Prices selected={selected} />
    );
  const labels = {
    po: 'Draf PO · ' + orders.length,
    shortage: 'Barang kurang · ' + receipts.length,
    margin: 'Margin · ' + margins.length,
  };
  const items = tab === 'po' ? orders : tab === 'shortage' ? receipts : margins;
  const rows =
    tab === 'po'
      ? orders.map((p) => [p.kode_po + ' · ' + p.pemasok?.nama, money(p.total_biaya)])
      : tab === 'shortage'
        ? receipts.map((r) => [r.kode_penerimaan, r.pesanan_pembelian?.pemasok?.nama])
        : margins.map((m) => [m.produk?.nama, m.margin_saat_ini_persen + '%']);
  return (
    <section className="card stack">
      <div className="heading">
        <h2 className="row">
          <ClipboardCheck />
          Antrean persetujuan
        </h2>
        {compact && (
          <button className="link" onClick={() => go('persetujuan', tab)}>
            Semua <ArrowRight />
          </button>
        )}
      </div>
      <Tabs
        choices={labels}
        value={tab}
        select={(v) => {
          select(v);
          show(undefined);
        }}
      />
      {!demo && (
        <small>Antrean berdasarkan data yang dimuat. Jumlah di ringkasan mencakup seluruh toko.</small>
      )}
      {compact ? (
        <div>
          {!rows.length && <p>Tidak ada keputusan tertunda.</p>}
          {rows.slice(0, 3).map(([name, detail], i) => (
            <button key={items[i].id} className="line spread" onClick={() => show(items[i].id)}>
              <b>{name}</b>
              <span>{detail}</span>
              <ArrowRight />
            </button>
          ))}
          {tab === 'po' && !!orders.length && (
            <small className="mt-3">
              Total draf · {money(orders.reduce((n, p) => n + Number(p.total_biaya), 0))}
            </small>
          )}
          {items.some((item) => item.id === selected) && (
            <Modal title="Tinjau keputusan" close={() => show(undefined)}>
              {content}
            </Modal>
          )}
        </div>
      ) : (
        content
      )}
    </section>
  );
}

function Sections({ pages, initial }: { pages: Record<string, [string, ReactNode]>; initial?: string }) {
  const { section } = useOwner();
  const [key, set] = useState(
    Object.hasOwn(pages, section) ? section : (initial ?? Object.keys(pages)[0]),
  );
  return (
    <>
      <Tabs
        choices={Object.fromEntries(Object.entries(pages).map(([key, [title]]) => [key, title]))}
        value={key}
        select={set}
      />
      <div className="stack" key={key}>
        {pages[key][1]}
      </div>
    </>
  );
}

interface Props {
  page: string;
  section: string;
  data: OwnerData;
  updateDemo?: (next: OwnerData) => void;
  refresh: () => Promise<void>;
  shared: ComponentProps<typeof AdminDashboard>;
  children: ReactNode;
  staffView: ReactNode;
  integrations: ReactNode;
}
function Page({ page, shared, children, staffView, integrations }: Props) {
  const { demo, section, data } = useOwner();
  switch (page) {
    case 'dashboard':
      return (
        <>
          <AdminDashboard {...shared} approvalPanel={<Queue compact />} />
          <div className="duo">
            <Activity brief />
            <Messages brief />
          </div>
        </>
      );
    case 'persetujuan':
      return <Queue />;
    case 'transaksi':
      return <Sales />;
    case 'kelola-produk':
      return (
        <Sections
          pages={{
            products: ['Produk & margin', <Inventory key="Inventory" batches={false} />],
            batches: ['Batch & FEFO', <Inventory key="Inventory" batches />],
            ...(!demo ? { manage: ['Kelola & tambah produk', children] as [string, ReactNode] } : {}),
          }}
        />
      );
    case 'restock':
      return <Planner />;
    case 'penerimaan':
      return demo ? (
        <Receipts />
      ) : (
        <Sections
          initial={Number(section) || data.receipts.length ? 'audit' : 'incoming'}
          pages={{
            audit: ['Audit nota', <Receipts key="Receipts" />],
            incoming: ['Terima barang', children],
          }}
        />
      );
    case 'margin':
      return demo ? (
        <section className="card stack">
          <h2>Riwayat usulan harga</h2>
          <Prices all />
        </section>
      ) : (
        children
      );
    case 'pemasok':
      return (
        <Sections
          pages={{
            list: ['Pemasok', <Suppliers key="Suppliers" catalog={false} />],
            quotes: ['Kuotasi & katalog lokal', <Suppliers key="Suppliers" catalog />],
            wa: ['Bot WhatsApp', <NotificationsPanel key="NotificationsPanel" />],
          }}
        />
      );
    case 'pengaturan': {
      const pages: Record<string, [string, ReactNode]> = {
        store: ['Toko', <StoreSettings key="StoreSettings" />],
        staff: ['Staf', demo ? <Staff /> : staffView],
        roles: ['Peran & izin', <Roles key="Roles" />],
        wa: ['WhatsApp pemilik', <NotificationsPanel key="NotificationsPanel" />],
        logs: ['Log agen AI', <Activity key="Activity" />],
      };
      if (!demo) pages.integrations = ['Integrasi', integrations];
      return <Sections pages={pages} initial={demo ? 'store' : 'integrations'} />;
    }
    default:
      return demo ? null : children;
  }
}
const notes: Record<string, string> = {
  dashboard: 'Ringkasan · purchase_orders, goods_receipts, margin_alerts',
  transaksi: 'Penjualan · sales, sale_items',
  'kelola-produk': 'Inventaris · products, product_batches, margin_alerts',
  restock: 'Pengadaan · purchase_orders, purchase_order_items, ai_agent_logs',
  penerimaan: 'Audit · goods_receipts, goods_receipt_items, shortage_resolutions',
  pemasok: 'Pemasok · suppliers, supplier_quotes',
  pengaturan: 'Pengaturan · stores, users, roles, ai_agent_logs',
  persetujuan: 'Keputusan · purchase_orders, shortage_resolutions, margin_alerts',
  margin: 'Harga · margin_alerts',
};
export function OwnerPages(props: Props) {
  const { updateDemo, data, refresh, shared, section } = props;
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [feedback, set] = useState<{ error: boolean; text: string }>();
  const [notesOn, toggle] = useState(false);
  const demo = !!updateDemo;
  async function run(command: Command) {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    set(undefined);
    try {
      if (updateDemo) {
        updateDemo(simulate(data, command, Date.now()));
        set({
          error: false,
          text:
            command.type === 'resolve' && command.option === 'FIND_BACKUP_SUPPLIER'
              ? 'Draf cadangan tersedia di Restok.'
              : 'Perubahan simulasi berhasil diterapkan.',
        });
      } else {
        const text = await submitOwnerCommand(command);
        await refresh();
        set({ error: false, text });
      }
      return true;
    } catch (error) {
      set({ error: true, text: errorMessage(error) });
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <OwnerContext.Provider value={{ demo, data, run, busy, go: shared.onNavigate, section }}>
      {demo && (
        <div className="owner-banner">
          <div className="row">
            <FlaskConical />
            <div>
              <b>Demo pemilik</b>
              <small>Data contoh · Tanpa pengiriman pesan · Reset saat keluar atau muat ulang</small>
            </div>
          </div>
          <button className="sm" aria-pressed={notesOn} onClick={() => toggle(!notesOn)}>
            Anotasi DB/API
          </button>
        </div>
      )}
      {notesOn && <code className="owner-note">{notes[props.page]}</code>}
      <Page {...props} />
      {feedback && (
        <Modal
          title={feedback.error ? 'Belum berhasil' : demo ? 'Simulasi lokal' : 'Hasil tindakan'}
          close={() => set(undefined)}
        >
          <p role={feedback.error ? 'alert' : 'status'} className="whitespace-pre-wrap">
            {feedback.text}
          </p>
          <button className="primary" onClick={() => set(undefined)}>
            Mengerti
          </button>
        </Modal>
      )}
    </OwnerContext.Provider>
  );
}
