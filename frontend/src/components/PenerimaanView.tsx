import type { SubmitEvent } from 'react';
import type { ItemPo, MessageResponse, OpsiSelisih, PenawaranCadangan, PenerimaanData } from '../api/types';
import { useState } from 'react';
import { AlertTriangle, Camera, CheckCircle2, ClipboardCheck, Truck } from 'lucide-react';
import { apiFetch, errorMessage, formatRp } from '../api/client';

type ReceiptField = 'jumlah_fisik_nota' | 'harga_nota' | 'tanggal_kadaluwarsa';
type RowEdit = Partial<Record<ReceiptField, string>>;

interface Props {
  canResolve: boolean;
  data: PenerimaanData | null;
  onRefresh: () => void;
}

export default function PenerimaanView({ canResolve, data, onRefresh }: Props) {
  const incomingPo = data?.incoming_po || [];
  const penerimaanList = data?.penerimaan || [];

  const [selectedPoId, setSelectedPoId] = useState('');
  const [fotoNota, setFotoNota] = useState<File | null>(null);
  const [itemEdits, setItemEdits] = useState<Record<number, RowEdit>>({});
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [backupQuotes, setBackupQuotes] = useState<PenawaranCadangan[]>([]);
  const [defaultExpiry] = useState(() => new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10));

  const activePo = incomingPo.find((p) => String(p.id) === String(selectedPoId)) || incomingPo[0];

  const getRowValue = (itemPo: ItemPo, field: ReceiptField, fallback: number | string) => {
    return itemEdits[itemPo.id]?.[field] ?? String(fallback);
  };

  const setRowValue = (itemPoId: number, field: ReceiptField, value: string) => {
    setItemEdits((prev) => ({
      ...prev,
      [itemPoId]: {
        ...(prev[itemPoId] || {}),
        [field]: value,
      },
    }));
  };

  const differences = (activePo?.items ?? []).flatMap((item) => {
    const qty = getRowValue(item, 'jumlah_fisik_nota', item.jumlah_dipesan);
    const price = getRowValue(item, 'harga_nota', item.harga_satuan_po);
    const delta = Number(qty) - item.jumlah_dipesan;
    const changes: string[] = [];
    if (qty && delta !== 0) changes.push(delta < 0 ? `kurang ${-delta}` : `lebih ${delta}`);
    if (price && Number(price) !== item.harga_satuan_po) {
      changes.push(`harga ${formatRp(item.harga_satuan_po)} menjadi ${formatRp(price)}`);
    }
    return changes.length ? [`${item.produk?.nama ?? 'Produk'} — ${changes.join(', ')}`] : [];
  });

  const handleReconcile = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!activePo) return;
    setSubmitting(true);
    setFeedback('');

    try {
      const form = new FormData();
      if (fotoNota) form.append('foto_nota', fotoNota);

      activePo.items.forEach((item, idx) => {
        const qty = getRowValue(item, 'jumlah_fisik_nota', item.jumlah_dipesan);
        const harga = getRowValue(item, 'harga_nota', item.harga_satuan_po);
        const ed = getRowValue(item, 'tanggal_kadaluwarsa', defaultExpiry);
        form.append(`items[${idx}][item_po_id]`, String(item.id));
        form.append(`items[${idx}][jumlah_fisik_nota]`, qty);
        form.append(`items[${idx}][harga_nota]`, harga);
        form.append(`items[${idx}][tanggal_kadaluwarsa]`, ed);
      });

      const res = await apiFetch(`/penerimaan/po/${activePo.id}/reconcile`, {
        method: 'POST',
        body: form,
      });
      setFeedback(res.message);
      setFotoNota(null);
      onRefresh();
    } catch (err) {
      setFeedback(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResolve = async (penerimaanId: number, opsi: OpsiSelisih) => {
    setFeedback('');
    try {
      const res = await apiFetch<MessageResponse & { backup_quotes: PenawaranCadangan[] | null }>(`/penerimaan/${penerimaanId}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ opsi }),
      });
      setFeedback(res.message);
      setBackupQuotes(res.backup_quotes ?? []);
      onRefresh();
    } catch (err) {
      setFeedback(errorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      {/* Form Penerimaan Barang & Foto Nota */}
      <div className="bg-ivory border border-border-soft rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-bold text-base flex items-center gap-2">
              <Truck className="w-5 h-5 text-sage-dark" />
              Periksa pesanan masuk
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Masukkan jumlah fisik, harga pada nota, dan tanggal kedaluwarsa tiap produk.
            </p>
          </div>
        </div>

        {feedback && (
          <div className="p-3 rounded-xl bg-mint border border-sage/40 text-xs font-semibold text-ink">
            {feedback}
          </div>
        )}

        {incomingPo.length === 0 ? (
          <p className="text-sm text-ink-muted py-6 text-center">
            Belum ada pesanan dalam perjalanan. Pesanan akan muncul setelah dikirim pemasok.
          </p>
        ) : (
          <form onSubmit={handleReconcile} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-ink-muted mb-1">Pilih PO Aktif</label>
                <select
                  aria-label="Pilih PO aktif"
                  value={activePo?.id || ''}
                  onChange={(e) => {
                    setSelectedPoId(e.target.value);
                    setFotoNota(null);
                  }}
                  className="w-full px-3.5 py-2 rounded-xl bg-cream border border-border-soft text-sm"
                >
                  {incomingPo.map((po) => (
                    <option key={po.id} value={po.id}>
                      {po.kode_po} — {po.pemasok?.nama} ({po.status === 'SENT_TO_SUPPLIER' ? 'Dikirim' : po.status})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink-muted mb-1">
                  Foto nota pemasok (opsional)
                </label>
                <label className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-cream border border-dashed border-sage text-xs cursor-pointer">
                  <Camera className="w-4 h-4 text-sage-dark" />
                  <span>{fotoNota ? fotoNota.name : 'Pilih / Foto Nota Pembelian...'}</span>
                  <input
                    key={activePo?.id}
                    type="file"
                    accept="image/*"
                    onChange={(e) => setFotoNota(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {activePo && (
              <div className="overflow-x-auto border border-border-soft rounded-xl">
                <table className="receiving w-full text-xs text-left">
                  <thead className="bg-cream text-ink-muted">
                    <tr>
                      <th className="p-3">Produk</th>
                      <th className="p-3">Dipesan</th>
                      <th className="p-3">Diterima</th>
                      <th className="p-3">Harga PO</th>
                      <th className="p-3">Harga Nota (Rp)</th>
                      <th className="p-3">Kedaluwarsa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-soft bg-ivory">
                    {activePo.items.map((item) => (
                      <tr key={item.id}>
                        <td data-label="Produk" className="p-3 font-semibold">
                          {item.produk?.nama}
                        </td>
                        <td data-label="Dipesan" className="p-3">
                          {item.jumlah_dipesan}
                        </td>
                        <td data-label="Diterima" className="p-3">
                          <input
                            type="number"
                            required
                            min="0"
                            value={getRowValue(item, 'jumlah_fisik_nota', item.jumlah_dipesan)}
                            aria-label={'Jumlah diterima ' + item.produk?.nama}
                            onChange={(e) => setRowValue(item.id, 'jumlah_fisik_nota', e.target.value)}
                            className="w-20 px-2 py-1 rounded-lg bg-cream border border-border-soft"
                          />
                        </td>
                        <td data-label="Harga PO" className="p-3">
                          {formatRp(item.harga_satuan_po)}
                        </td>
                        <td data-label="Harga nota (Rp)" className="p-3">
                          <input
                            type="number"
                            required
                            min="0"
                            value={getRowValue(item, 'harga_nota', item.harga_satuan_po)}
                            aria-label={'Harga nota ' + item.produk?.nama}
                            onChange={(e) => setRowValue(item.id, 'harga_nota', e.target.value)}
                            className="w-28 px-2 py-1 rounded-lg bg-cream border border-border-soft"
                          />
                        </td>
                        <td data-label="Kedaluwarsa" className="p-3">
                          <input
                            type="date"
                            value={getRowValue(item, 'tanggal_kadaluwarsa', defaultExpiry)}
                            aria-label={'Kedaluwarsa ' + item.produk?.nama}
                            onChange={(e) => setRowValue(item.id, 'tanggal_kadaluwarsa', e.target.value)}
                            className="px-2 py-1 rounded-lg bg-cream border border-border-soft"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {differences.length > 0 && (
              <div role="status" className="note rounded-xl p-4">
                <strong>Periksa selisih dengan PO sebelum menyimpan</strong>
                {differences.map((reason, index) => <p key={index}>{reason}</p>)}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 rounded-xl bg-sage hover:bg-sage-dark text-ink font-bold text-sm flex items-center gap-2 cursor-pointer"
              >
                <ClipboardCheck className="w-4 h-4" />
                {submitting ? 'Merekonsiliasi Nota...' : 'Periksa dan simpan penerimaan'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Pemasok Cadangan jika ditemukan */}
      {backupQuotes.length > 0 && (
        <div className="bg-mint border border-sage rounded-2xl p-4 space-y-2 text-xs">
          <p className="font-bold text-sm">Rekomendasi Pemasok Cadangan (Opsi 3):</p>
          {backupQuotes.map((q) => (
            <div
              key={q.id}
              className="flex justify-between bg-ivory p-2.5 rounded-xl border border-border-soft"
            >
              <span>
                <strong>{q.produk?.nama}</strong> &rarr; {q.pemasok?.nama} (MOQ {q.moq})
              </span>
              <span className="font-bold">{formatRp(q.harga_beli)}</span>
            </div>
          ))}
        </div>
      )}

      {/* Riwayat Rekonsiliasi & Penanganan Barang Kurang (3 Opsi 1-Klik) */}
      <div className="bg-ivory border border-border-soft rounded-2xl p-5 space-y-3">
        <h3 className="font-bold text-base">Riwayat pemeriksaan nota</h3>
        {penerimaanList.length === 0 ? (
          <p className="text-sm text-ink-muted py-4 text-center">Belum ada riwayat penerimaan barang.</p>
        ) : (
          <div className="space-y-3">
            {penerimaanList.map((p) => (
              <div
                key={p.id}
                className="border border-border-soft rounded-2xl p-4 bg-cream/40 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-sm">{p.kode_penerimaan}</span>
                    <span className="ml-2 text-xs text-ink-muted">
                      PO: {p.pesanan_pembelian?.kode_po} ({p.pesanan_pembelian?.pemasok?.nama})
                    </span>
                  </div>
                  <span
                    className={`text-xs font-bold px-2.5 py-1 rounded-full flex items-center gap-1 ${
                      p.status_rekonsiliasi === 'DISCREPANCY'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-mint text-ink'
                    }`}
                  >
                    {p.status_rekonsiliasi === 'DISCREPANCY' ? (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    {p.status_rekonsiliasi === 'DISCREPANCY'
                      ? 'Ada selisih'
                      : p.status_rekonsiliasi === 'MATCHED'
                        ? 'Sesuai'
                        : 'Selesai'}
                    {p.opsi_barang_kurang ? ` (${p.opsi_barang_kurang})` : ''}
                  </span>
                </div>

                <div className="text-xs space-y-1 bg-ivory p-3 rounded-xl border border-border-soft">
                  {p.items?.map((i) => (
                    <div key={i.id} className="flex flex-wrap justify-between gap-2">
                      <span>{i.produk?.nama}</span>
                      <span>
                        PO: {i.jumlah_po} | Nota: {i.jumlah_fisik_nota} | Harga Nota:{' '}
                        {formatRp(i.harga_nota)} ({i.status_item})
                      </span>
                    </div>
                  ))}
                  {p.hasil_ekstraksi_ai?.wa_discrepancy_alert?.ok && (
                    <div className="pt-1.5 mt-1.5 border-t border-border-soft text-amber-800 font-semibold">
                      AI Otomatis: Notifikasi WA barang kurang/selisih telah dikirim ke supplier (
                      {p.hasil_ekstraksi_ai.wa_discrepancy_alert.to ||
                        p.pesanan_pembelian?.pemasok?.no_wa}
                      ).
                    </div>
                  )}
                </div>

                {canResolve && p.status_rekonsiliasi === 'DISCREPANCY' && (
                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <span className="text-xs font-semibold text-ink-muted mr-auto">
                      Pilih Tindakan Pemilik (1-Klik):
                    </span>
                    <button
                      onClick={() => handleResolve(p.id, 'PARTIAL_CLOSE')}
                      className="px-3 py-1.5 rounded-xl bg-ivory border border-border-soft hover:bg-mint text-xs font-semibold cursor-pointer"
                    >
                      1. Terima Parsial &amp; Tutup PO
                    </button>
                    <button
                      onClick={() => handleResolve(p.id, 'BACKORDER')}
                      className="px-3 py-1.5 rounded-xl bg-ivory border border-border-soft hover:bg-mint text-xs font-semibold cursor-pointer"
                    >
                      2. Tunggu Susulan (Backorder)
                    </button>
                    <button
                      onClick={() => handleResolve(p.id, 'FIND_BACKUP_SUPPLIER')}
                      className="px-3 py-1.5 rounded-xl bg-sage hover:bg-sage-dark text-ink text-xs font-bold cursor-pointer"
                    >
                      3. Cari Pemasok Cadangan
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
