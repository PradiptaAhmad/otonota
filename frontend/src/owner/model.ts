import type {
  Produk,
  Pemasok,
  OpsiSelisih,
  PenerimaanData,
  PesananPembelian,
  RekomendasiHarga,
  Transaksi,
  Pengguna,
  RestockData,
} from '../api/types.ts';
import { wibDate } from '../utils/time.ts';

import { batchState } from '../utils/fefo.ts';

export type Receipt = PenerimaanData['penerimaan'][number];
export type Plan = RestockData['rencana_restock'][number];
export const resources = {
  products: 'Produk',
  product_batches: 'Batch stok',
  purchase_orders: 'Pesanan',
  goods_receipts: 'Penerimaan',
  sales: 'Penjualan',
  margin_alerts: 'Margin',
};
export const actions = ['read', 'write', 'approve'] as const;
export type Permissions = Partial<Record<keyof typeof resources | '*', (typeof actions)[number][]>>;
export type RoleKey = 'admin' | 'kasir' | 'gudang';
export interface Store {
  name: string;
  address: string;
  default_min_margin_pct: number;
  default_restock_budget: number;
  ai_limit_remaining: number | null;
}
export interface AgentLog {
  session_id: string;
  workflow_type: 'RESTOCK_PLAN' | 'RECEIPT_RECONCILE' | 'ALT_SUPPLIER';
  step_number: number;
  tool_name: string | null;
  reasoning_text: string | null;
  duration_ms: number | null;
  input_payload?: unknown;
  output_payload?: unknown;
  status: 'SUCCESS' | 'ERROR' | 'TIMEOUT' | null;
  created_at?: string;
}
export const triggers = {
  po: 'Draf Split-PO siap',
  shortage: 'Barang kurang',
  margin: 'Margin rendah',
  fefo: 'Batch jatuh tempo dalam 30 hari',
};
export interface Notifications {
  owner_phone: string;
  enabled: Record<keyof typeof triggers, boolean>;
  templates: Record<'po' | 'shortage', string>;
}
export interface WaLog {
  id: number;
  created_at: string;
  ref: string;
  type: keyof typeof triggers | 'test';
  message: string;
  status: 'SENT' | 'FAILED' | 'PENDING';
}
export interface OwnerData {
  products: Produk[];
  orders: PesananPembelian[];
  plans: Plan[];
  receipts: Receipt[];
  margins: RekomendasiHarga[];
  suppliers: Pemasok[];
  sales: Transaksi[];
  staff: Pengguna[];
  logs: AgentLog[];
  gateway: boolean | null;
  store?: Store;
  permissions?: Record<RoleKey, Permissions>;
  notifications?: Notifications;
  messages?: WaLog[];
}
export type Command =
  | { type: 'plan'; budget: number; note: string }
  | {
      type: 'order';
      id: number;
      decision: 'approve' | 'reject';
      message?: string;
      quantities: Record<number, number>;
    }
  | { type: 'resolve'; id: number; option: OpsiSelisih }
  | { type: 'price'; id: number; price: number | null }
  | { type: 'store'; store: Store }
  | { type: 'permissions'; role: RoleKey; permissions: Permissions }
  | { type: 'supplier'; supplier: Omit<Pemasok, 'id'> }
  | { type: 'notifications'; settings: Notifications }
  | { type: 'retry'; id: number }
  | { type: 'test' };

export function difference(item: Receipt['items'][number]) {
  const flags: string[] = [];
  if (item.jumlah_fisik_nota < item.jumlah_po) flags.push('SHORTAGE');
  if (item.jumlah_fisik_nota > item.jumlah_po) flags.push('OVERAGE');
  if (
    item.harga_po != null
      ? Number(item.harga_nota) !== Number(item.harga_po)
      : ['PRICE_DIFF', 'BOTH_DIFF'].includes(item.status_item)
  )
    flags.push('PRICE_MISMATCH');
  return flags.length ? flags : ['MATCH'];
}
export function pending(data: OwnerData) {
  return {
    orders: data.orders.filter((p) => p.status === 'PENDING_APPROVAL'),
    receipts: data.receipts.filter((r) => r.status_rekonsiliasi === 'DISCREPANCY'),
    margins: data.margins.filter((m) => m.status === 'PENDING_APPROVAL'),
  };
}
export function quotes(data: OwnerData) {
  return data.products.flatMap((p) =>
    (p.pemasok ?? []).map((q) => ({
      ...q,
      product: p,
      supplier: data.suppliers.find((s) => s.id === q.pemasok_id) ?? q.pemasok,
    })),
  );
}
export const poTotal = (po: PesananPembelian, quantities: Record<number, number> = {}) =>
  po.items.reduce(
    (n, i) => n + i.harga_satuan_po * (quantities[i.id] ?? i.jumlah_dipesan),
    Number(po.ongkos_kirim),
  );
export function orderCheck(
  data: OwnerData,
  po: PesananPembelian,
  quantities: Record<number, number>,
  edits: Record<number, Record<number, number>> = {},
) {
  const plan = po.rencana_restock?.kode_rencana;
  const cap = data.plans.find((p) => p.kode_rencana === plan)?.anggaran_maksimal;
  const combined = data.orders
    .filter(
      (p) =>
        p.id !== po.id && plan && p.rencana_restock?.kode_rencana === plan && p.status !== 'CANCELLED',
    )
    .reduce(
      (sum, p) =>
        sum + (p.status === 'PENDING_APPROVAL' ? poTotal(p, edits[p.id]) : Number(p.total_biaya)),
      poTotal(po, quantities),
    );
  const catalog = quotes(data);
  const minimum = (item: PesananPembelian['items'][number]) =>
    item.moq ?? catalog.find((q) => q.id === item.produk_pemasok_id)?.moq ?? 1;
  const invalid = po.items.some((item) => {
    const qty = quantities[item.id] ?? item.jumlah_dipesan;
    return !Number.isSafeInteger(qty) || qty < minimum(item);
  });
  return {
    minimum,
    cap,
    combined,
    issue: invalid
      ? 'Jumlah harus bulat dan memenuhi minimum pesanan.'
      : cap != null && combined > cap
        ? 'Total rencana melebihi anggaran.'
        : '',
  };
}
export function fromPlans(plans: Plan[]): AgentLog[] {
  return plans.flatMap((p) =>
    (p.log_agen_ai ?? []).map(
      (s) =>
        ({
          session_id: p.kode_rencana,
          workflow_type: 'RESTOCK_PLAN',
          step_number: s.step,
          tool_name: s.tool,
          reasoning_text: s.thought,
          output_payload: s.observation,
          status: null,
          duration_ms: null,
        }) as const,
    ),
  );
}
export function demoSummary(data: OwnerData, now: number) {
  const today = wibDate(now);
  const todaySales = data.sales.filter(
    (s) => wibDate(s.waktu_transaksi) === today && s.status_pembayaran === 'paid',
  );
  const queue = pending(data);
  const fefo_alerts = data.products.flatMap((p) =>
    p.batches
      .filter((b) => ['Segera', 'Kedaluwarsa'].includes(batchState(b, today)))
      .map((b) => ({
        batch_id: b.id,
        produk_nama: p.nama,
        kode_batch: b.kode_batch,
        jumlah_sisa: b.jumlah_sisa,
        tanggal_kadaluwarsa: b.tanggal_kadaluwarsa!,
        sisa_hari: (Date.parse(b.tanggal_kadaluwarsa!) - Date.parse(today)) / 86400000,
      })),
  );
  return {
    ringkasan: {
      omzet_hari_ini: todaySales.reduce((n, s) => n + s.total_bayar, 0),
      transaksi_hari_ini: todaySales.length,
      total_produk: data.products.length,
      stok_menipis: data.products.filter((p) => p.stok_menipis).length,
      fefo_alert_count: fefo_alerts.length,
      po_menunggu_approval: queue.orders.length,
      selisih_nota_pending: queue.receipts.length,
      margin_alert_pending: queue.margins.length,
    },
    fefo_alerts,
    transaksi_terbaru: data.sales,
  };
}
