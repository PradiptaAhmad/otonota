import type { Pengguna, Produk, PesananPembelian, Pemasok, Transaksi } from '../api/types.ts';
import { wibDate } from '../utils/time.ts';
import { orderCheck, quotes, type OwnerData, type AgentLog, type Command, type WaLog } from './model.ts';

export const demoUser: Pengguna = {
  id: 1,
  nama: 'Dewi Lestari',
  email: 'pemilik@example.test',
  no_wa: null,
  aktif: true,
  role: null,
  peran: 'pemilik',
};
export const stages = [
  'Cek stok dan laju jual',
  'Ambil kuotasi',
  'Bandingkan harga dan MOQ',
  'Simpan draf PO',
];
const tools = [
  'get_low_stock_and_velocity',
  'fetch_supplier_quotes',
  'optimize_split_po',
  'create_draft_po',
];
function trace(
  session: string,
  now: number,
  workflow: AgentLog['workflow_type'],
  result: string,
): AgentLog[] {
  const receipt = workflow === 'RECEIPT_RECONCILE';
  const names = receipt ? ['extract_receipt', 'compare_po'] : tools;
  return names.map((name, i) => ({
    session_id: session,
    workflow_type: workflow,
    step_number: i + 1,
    tool_name: name,
    created_at: new Date(now).toISOString(),
    duration_ms: [315, 720, 242, 84][i],
    status: 'SUCCESS',
    reasoning_text: receipt ? ['Membaca nota pemasok', 'Memeriksa jumlah dan harga'][i] : stages[i],
    output_payload: i === names.length - 1 ? result : null,
  }));
}
function product(
  id: number,
  nama: string,
  hpp: number,
  harga: number,
  stok: number,
  days: number,
  supplier: number,
  moq: number,
): Produk {
  return {
    id,
    nama,
    kode_barcode: '89900512340' + id,
    kategori: 'sembako',
    satuan: 'pcs',
    harga_jual: harga,
    hpp_rata_rata: hpp,
    margin_minimum_persen: id === 1 ? 15 : null,
    gambar_url: null,
    total_stok: stok,
    stok_menipis: stok <= 12,
    stok_minimum: 12,
    kecepatan_jual_harian: 3,
    nearest_ed: null,
    batches: [
      {
        id,
        kode_batch: 'B-01' + id,
        kode_po: 'PO-08' + id,
        jumlah_awal: 48,
        jumlah_sisa: stok,
        tanggal_kadaluwarsa: wibDate(Date.now() + days * 86400000),
      },
    ],
    pemasok: [
      {
        id,
        pemasok_id: supplier,
        harga_beli: hpp,
        moq,
        ongkos_kirim: 35000,
        sumber: supplier === 1 ? 'API' : 'LOCAL_CATALOG',
      },
    ],
  };
}
function order(id: number, supplier: Pemasok, session: string): PesananPembelian {
  return {
    id,
    kode_po: 'PO-' + String(id).padStart(3, '0'),
    pemasok: supplier,
    status: 'PENDING_APPROVAL',
    items: [],
    total_barang: 0,
    ongkos_kirim: supplier.ongkos_kirim_default ?? 0,
    total_biaya: 0,
    rencana_restock: { kode_rencana: session },
  };
}
// Simulasi deterministik untuk menguji alur UI. Optimasi sebenarnya milik layanan restok.
function plan(
  data: OwnerData,
  budget: number,
  now: number,
  alternate?: { product: string; qty: number; exclude: number },
  note = '',
) {
  const session = 'AI-' + (data.plans.length + 1);
  const orders: PesananPembelian[] = [];
  const used = new Set<number>();
  let remaining = budget;
  let id = Math.max(90, ...data.orders.map((o) => o.id));
  for (const q of quotes(data).sort((a, b) => a.harga_beli - b.harga_beli)) {
    const p = q.product;
    if (!q.supplier || used.has(p.id) || !q.supplier.aktif) continue;
    if (alternate ? p.nama !== alternate.product || q.pemasok_id === alternate.exclude : !p.stok_menipis)
      continue;
    const existing = orders.find((o) => o.pemasok?.id === q.pemasok_id);
    const po = existing ?? order(++id, q.supplier, session);
    const ship = existing ? 0 : po.ongkos_kirim;
    const qty = Math.min(
      Math.max(q.moq, alternate?.qty ?? Math.ceil(14 * p.kecepatan_jual_harian - p.total_stok)),
      Math.floor((remaining - ship) / q.harga_beli),
    );
    if (qty < q.moq) continue;
    if (!existing) orders.push(po);
    const subtotal = qty * q.harga_beli;
    po.items.push({
      id: q.id,
      produk: { nama: p.nama },
      produk_pemasok_id: q.id,
      moq: q.moq,
      jumlah_dipesan: qty,
      harga_satuan_po: q.harga_beli,
      subtotal,
    });
    po.total_barang += subtotal;
    po.total_biaya = po.total_barang + po.ongkos_kirim;
    remaining -= subtotal + ship;
    used.add(p.id);
  }
  if (!orders.length) throw new Error('Tidak ada kuotasi yang memenuhi anggaran dan minimum pesanan.');
  data.orders.unshift(...orders);
  data.plans.unshift({ kode_rencana: session, log_agen_ai: null, anggaran_maksimal: budget });
  const logs = trace(
    session,
    now,
    alternate ? 'ALT_SUPPLIER' : 'RESTOCK_PLAN',
    orders.map((p) => p.kode_po).join(', '),
  );
  logs[0].input_payload = { anggaran: budget, catatan: note };
  data.logs.unshift(...logs);
}
export function demoData(): OwnerData {
  const now = Date.now();
  const time = (minutes: number) => new Date(now - minutes * 60000).toISOString();
  const products = [
    product(1, 'Minyak goreng 2 L', 31000, 34000, 8, 120, 1, 24),
    product(2, 'Gula pasir 1 kg', 14300, 17500, 10, 23, 2, 20),
    product(3, 'Beras premium 5 kg', 65500, 79000, 32, 70, 1, 10),
    product(4, 'Susu UHT 1 L', 14500, 18500, 18, -2, 2, 12),
  ];
  products[0].pemasok!.push({
    id: 5,
    pemasok_id: 2,
    harga_beli: 31500,
    moq: 6,
    ongkos_kirim: 35000,
    sumber: 'LOCAL_CATALOG',
  });
  const suppliers: Pemasok[] = ['Distribusi Nusantara', 'Sumber Pangan Jaya'].map((nama, i) => ({
    id: i + 1,
    nama,
    no_wa: '628000000000' + i,
    ongkos_kirim_default: 35000,
    is_api_enabled: i === 0,
    aktif: true,
  }));
  const sales: Transaksi[] = [0, 18, 70, 1440, 1480, 2880, 4320, 4380, 5760, 7200, 8640].map((m, i) => {
    const p = products[i % 3],
      jumlah = 1 + (i % 3),
      subtotal = p.harga_jual * jumlah;
    return {
      id: i + 1,
      kode_transaksi: 'INV-' + (1048 - i),
      waktu_transaksi: time(m),
      pengguna: { nama: 'Sari' },
      total_item: jumlah,
      subtotal,
      diskon: 0,
      biaya_admin: 0,
      total_bayar: subtotal,
      uang_diterima: subtotal,
      kembalian: 0,
      metode_bayar: 'tunai',
      status_pembayaran: 'paid',
      items: [
        {
          id: i + 1,
          produk: { nama: p.nama },
          jumlah,
          harga_satuan: p.harga_jual,
          subtotal,
          hpp_satuan: p.hpp_rata_rata,
          batch_stok: p.batches[0],
        },
      ],
    };
  });
  const previous = order(88, suppliers[0], 'AI-0');
  previous.items = products.map((p, i) => ({
    id: p.id,
    produk: { nama: p.nama },
    jumlah_dipesan: 24,
    harga_satuan_po: i === 1 ? 14000 : p.hpp_rata_rata!,
    subtotal: 24 * (i === 1 ? 14000 : p.hpp_rata_rata!),
  }));
  previous.total_barang = previous.items.reduce((n, i) => n + i.subtotal, 0);
  previous.total_biaya = previous.total_barang + previous.ongkos_kirim;
  previous.status = 'APPROVED';
  previous.disetujui_pada = time(200);
  previous.approved_by = 1;
  const data: OwnerData = {
    products,
    sales,
    suppliers,
    orders: [previous],
    plans: [],
    gateway: true,
    store: {
      name: 'Toko Berkah Mandiri',
      address: 'Jl. Merdeka 12, Bogor',
      default_min_margin_pct: 10,
      default_restock_budget: 5000000,
      ai_limit_remaining: 984500,
    },
    staff: [
      demoUser,
      ...(['gudang', 'kasir'] as const).map((peran, i) => ({
        ...demoUser,
        peran,
        id: i + 2,
        nama: i ? 'Sari' : 'Raka',
        email: peran + '@example.test',
      })),
    ],
    margins: [
      {
        id: 1,
        produk_id: 1,
        produk: { nama: products[0].nama },
        hpp_lama: 27000,
        hpp_baru: 31000,
        margin_saat_ini_persen: 8.82,
        margin_minimum_persen: 15,
        harga_jual_lama: 34000,
        harga_jual_disarankan: 36500,
        status: 'PENDING_APPROVAL',
      },
    ],
    receipts: [
      {
        id: 1,
        kode_penerimaan: 'GR-088',
        waktu_terima: time(42),
        pengguna: { nama: 'Raka' },
        confidence: 96,
        session_id: 'OCR-088',
        pesanan_pembelian: previous,
        status_rekonsiliasi: 'DISCREPANCY',
        opsi_barang_kurang: null,
        hasil_ekstraksi_ai: null,
        items: previous.items.map((i, k) => ({
          id: i.id,
          produk: i.produk,
          jumlah_po: 24,
          jumlah_fisik_nota: [18, 24, 25, 24][k],
          harga_po: i.harga_satuan_po,
          harga_nota: products[k].hpp_rata_rata!,
          status_item: k === 1 ? 'PRICE_DIFF' : k === 3 ? 'MATCH' : 'QTY_SHORT',
        })),
      },
    ],
    permissions: {
      admin: { '*': ['read', 'write', 'approve'] },
      gudang: {
        products: ['read'],
        product_batches: ['read', 'write'],
        purchase_orders: ['read'],
        goods_receipts: ['read', 'write'],
      },
      kasir: { products: ['read'], sales: ['read', 'write'] },
    },
    notifications: {
      owner_phone: '6280000000099',
      enabled: { po: true, shortage: true, margin: true, fefo: true },
      templates: {
        po: 'Halo {supplier}, berikut pesanan {po} dari {store}.\n{items}\nOngkir {shipping}\nTotal {total}',
        shortage: 'Halo {supplier}, ada selisih pada {po}.\n{items}\n{action}',
      },
    },
    messages: [
      {
        id: 2,
        created_at: time(12),
        ref: 'AI-1',
        type: 'po',
        message: 'Dua draf siap ditinjau.',
        status: 'SENT',
      },
      {
        id: 1,
        created_at: time(42),
        ref: 'GR-088',
        type: 'shortage',
        message: 'Kiriman minyak kurang 6 pcs.',
        status: 'FAILED',
      },
    ],
    logs: [
      ...trace('OCR-088', now - 42 * 60000, 'RECEIPT_RECONCILE', '3 selisih'),
      ...trace('AI-0', now - 240 * 60000, 'RESTOCK_PLAN', 'PO-088'),
    ],
  };
  plan(data, 5000000, now - 12 * 60000);
  return data;
}

export function simulate(source: OwnerData, command: Command, now: number): OwnerData {
  const data = structuredClone(source);
  const at = new Date(now).toISOString();
  function notify(type: WaLog['type'], ref: string, message: string) {
    if (!data.notifications?.owner_phone || (type !== 'test' && !data.notifications.enabled[type]))
      return;
    data.messages?.unshift({ id: now, created_at: at, type, ref, message, status: 'SENT' });
  }
  switch (command.type) {
    case 'plan':
      plan(data, command.budget, now, undefined, command.note);
      notify('po', data.plans[0].kode_rencana, 'Rencana restok siap ditinjau.');
      break;
    case 'order': {
      const po = data.orders.find((p) => p.id === command.id);
      if (po?.status !== 'PENDING_APPROVAL') throw new Error('PO sudah diproses.');
      if (command.decision === 'reject') {
        po.status = 'CANCELLED';
        break;
      }
      const { issue } = orderCheck(data, po, command.quantities);
      if (issue) throw new Error(issue);
      for (const i of po.items) {
        i.jumlah_dipesan = command.quantities[i.id] ?? i.jumlah_dipesan;
        i.subtotal = i.jumlah_dipesan * i.harga_satuan_po;
      }
      po.total_barang = po.items.reduce((n, i) => n + i.subtotal, 0);
      po.total_biaya = po.total_barang + po.ongkos_kirim;
      po.status = 'APPROVED';
      po.wa_draft = command.message;
      po.approved_by = demoUser.id;
      po.disetujui_pada = at;
      break;
    }
    case 'price': {
      const alert = data.margins.find((m) => m.id === command.id);
      if (alert?.status !== 'PENDING_APPROVAL') throw new Error('Harga sudah ditinjau.');
      alert.status = command.price == null ? 'REJECTED' : 'APPROVED';
      alert.disetujui_pada = at;
      alert.disetujui_oleh = demoUser.id;
      const p = data.products.find((p) => p.id === alert.produk_id);
      if (p && command.price != null) {
        if (!Number.isFinite(command.price) || command.price < 100)
          throw new Error('Harga tidak valid.');
        p.harga_jual = command.price;
        alert.harga_jual_disarankan = command.price;
      }
      break;
    }
    case 'resolve': {
      const receipt = data.receipts.find((r) => r.id === command.id);
      if (receipt?.status_rekonsiliasi !== 'DISCREPANCY') throw new Error('Nota sudah ditinjau.');
      const po = data.orders.find((p) => p.kode_po === receipt.pesanan_pembelian?.kode_po);
      const item = receipt.items.find((i) => i.jumlah_po > i.jumlah_fisik_nota);
      if (command.option === 'FIND_BACKUP_SUPPLIER' && item && po?.pemasok) {
        plan(data, data.store!.default_restock_budget, now, {
          product: item.produk!.nama,
          qty: item.jumlah_po - item.jumlah_fisik_nota,
          exclude: po.pemasok.id,
        });
        notify('po', data.plans[0].kode_rencana, 'Draf pemasok cadangan siap ditinjau.');
      }
      receipt.status_rekonsiliasi = 'RESOLVED';
      receipt.opsi_barang_kurang = command.option;
      receipt.resolved_at = at;
      receipt.resolved_by = demoUser.id;
      if (po) po.status = command.option === 'BACKORDER' ? 'BACKORDER' : 'COMPLETED';
      break;
    }
    case 'store':
      data.store = command.store;
      break;
    case 'permissions':
      if (data.permissions) data.permissions[command.role] = command.permissions;
      break;
    case 'supplier':
      data.suppliers.push({ ...command.supplier, id: now });
      break;
    case 'notifications':
      data.notifications = command.settings;
      break;
    case 'retry': {
      const log = data.messages?.find((m) => m.id === command.id);
      if (log) {
        log.status = 'SENT';
        log.created_at = at;
      }
      break;
    }
    case 'test':
      notify('test', 'Tes', 'Notifikasi pemilik aktif.');
      break;
  }
  return data;
}
