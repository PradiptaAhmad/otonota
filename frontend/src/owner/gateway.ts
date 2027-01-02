import { apiFetch, formatRp } from '../api/client';
import type { MessageResponse, PenawaranCadangan, WaResult } from '../api/types';
import type {
  DashboardData,
  PegawaiData,
  Pemasok,
  PenerimaanData,
  Produk,
  RekomendasiHarga,
  RestockData,
  Transaksi,
} from '../api/types';
import { fromPlans, type Command, type OwnerData } from './model';

interface Loaded {
  products: Produk[];
  sales: Transaksi[] | null;
  dashboard: DashboardData | null;
  pegawaiData: PegawaiData | null;
  suppliers: Pemasok[];
  penerimaanData: PenerimaanData | null;
  restockData: RestockData | null;
  marginList: RekomendasiHarga[];
  waStatus: WaResult | null;
}

// Bidang yang belum didukung tetap undefined. Jangan gabungkan contoh dengan data toko.
export function toOwnerData({
  products,
  sales,
  dashboard,
  pegawaiData,
  suppliers,
  penerimaanData,
  restockData,
  marginList,
  waStatus,
}: Loaded): OwnerData {
  return {
    products,
    sales: sales ?? dashboard?.transaksi_terbaru ?? [],
    staff: pegawaiData?.pegawai ?? [],
    suppliers,
    receipts: penerimaanData?.penerimaan ?? [],
    orders: restockData?.pesanan_pembelian ?? [],
    plans: restockData?.rencana_restock ?? [],
    margins: marginList,
    logs: fromPlans(restockData?.rencana_restock ?? []),
    gateway: waStatus?.ok ?? null,
  };
}

// Implementasikan perintah baru di sini setelah kontrak endpoint disepakati.
export async function submitOwnerCommand(command: Command): Promise<string> {
  const post = <T = MessageResponse>(path: string, body?: unknown) =>
    apiFetch<T>(path, { method: 'POST', body: JSON.stringify(body) });
  switch (command.type) {
    case 'plan':
      return (
        await post('/restock/agent-run', {
          anggaran_maksimal: command.budget,
          instruksi_tambahan: command.note,
        })
      ).message;
    case 'order': {
      if (command.decision === 'reject')
        return (await post('/po/' + command.id + '/revise', { catatan: 'Ditolak oleh pemilik' }))
          .message;
      if (Object.keys(command.quantities).length) throw new Error('API belum menerima revisi jumlah.');
      const result = await post<{ wa_result: WaResult | null }>('/po/' + command.id + '/approve');
      return result.wa_result?.ok
        ? 'PO disetujui dan WhatsApp terkirim.'
        : 'PO disetujui. Pengiriman WhatsApp belum terkonfirmasi. ' + (result.wa_result?.error ?? '');
    }
    case 'resolve': {
      const result = await post<MessageResponse & { backup_quotes: PenawaranCadangan[] | null }>(
        '/penerimaan/' + command.id + '/resolve',
        { opsi: command.option },
      );
      const rows = result.backup_quotes?.map((q) =>
        [q.produk?.nama, q.pemasok?.nama, formatRp(q.harga_beli), 'min. ' + q.moq].join(' · '),
      );
      return (
        result.message +
        (command.option === 'FIND_BACKUP_SUPPLIER'
          ? '\n' + (rows?.join('\n') || 'Belum ada kuotasi cadangan.')
          : '')
      );
    }
    case 'price':
      return (
        await post(
          '/margin/' + command.id + (command.price === null ? '/reject' : '/approve'),
          command.price === null ? undefined : { harga_jual_baru: command.price },
        )
      ).message;
    default:
      throw new Error('Fitur ini menunggu API. Coba di demo pemilik.');
  }
}
