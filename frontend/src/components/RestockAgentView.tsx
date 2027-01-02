import type { SubmitEvent } from 'react';
import type { MessageResponse, RestockData, WaResult } from '../api/types';
import { useState } from 'react';
import { Bot, Check, Play, Send, ShieldCheck, X } from 'lucide-react';
import { apiFetch, errorMessage, formatRp } from '../api/client';

interface Props {
  isOwner: boolean;
  restockData: RestockData | null;
  onRefresh: () => void;
}

export default function RestockAgentView({ isOwner, restockData, onRefresh }: Props) {
  const [anggaran, setAnggaran] = useState('5000000');
  const [instruksi, setInstruksi] = useState('Prioritaskan barang frozen dan bahan dapur fast-moving');
  const [running, setRunning] = useState(false);
  const [busyPoId, setBusyPoId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState('');

  const rencanaList = restockData?.rencana_restock || [];
  const poList = restockData?.pesanan_pembelian || [];

  const handleRunAgent = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setRunning(true);
    setFeedback('');
    try {
      const res = await apiFetch('/restock/agent-run', {
        method: 'POST',
        body: JSON.stringify({
          anggaran_maksimal: Number(anggaran),
          instruksi_tambahan: instruksi,
        }),
      });
      setFeedback(res.message);
      onRefresh();
    } catch (err) {
      setFeedback(errorMessage(err));
    } finally {
      setRunning(false);
    }
  };

  const handleApprovePo = async (poId: number) => {
    setBusyPoId(poId);
    setFeedback('');
    try {
      const res = await apiFetch<MessageResponse & { wa_result: WaResult | null }>(`/po/${poId}/approve`, { method: 'POST' });
      const waInfo = res.wa_result?.ok
        ? 'Notifikasi PO terkirim via WhatsApp OpenWA!'
        : `PO disetujui (WA: ${res.wa_result?.error || 'cek sesi WA'}).`;
      setFeedback(`${res.message} ${waInfo}`);
      onRefresh();
    } catch (err) {
      setFeedback(errorMessage(err));
    } finally {
      setBusyPoId(null);
    }
  };

  const handleRevisePo = async (poId: number) => {
    setBusyPoId(poId);
    setFeedback('');
    try {
      const res = await apiFetch(`/po/${poId}/revise`, {
        method: 'POST',
        body: JSON.stringify({ catatan: 'Direvisi pemilik melalui Admin Panel' }),
      });
      setFeedback(res.message);
      onRefresh();
    } catch (err) {
      setFeedback(errorMessage(err));
    } finally {
      setBusyPoId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Trigger Agen AI */}
      <form
        onSubmit={handleRunAgent}
        className="bg-ivory border border-border-soft rounded-2xl p-5 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-bold text-base flex items-center gap-2">
              <Bot className="w-5 h-5 text-sage-dark" />
              Anggaran belanja
            </h2>
            <p className="text-xs text-ink-muted mt-1">
              Sistem membandingkan harga, stok, dan ongkir sebelum membagi pesanan ke setiap pemasok.
            </p>
          </div>
          <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-mint text-ink shrink-0">
            Persetujuan pemilik
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-ink-muted mb-1">
              Batas anggaran (Rp)
            </label>
            <input
              type="number"
              min="50000"
              step="50000"
              aria-label="Batas anggaran (Rp)"
              value={anggaran}
              onChange={(e) => setAnggaran(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-cream border border-border-soft text-sm font-semibold"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-ink-muted mb-1">
              Catatan untuk rencana restok
            </label>
            <textarea
              rows={2}
              aria-label="Catatan untuk rencana restok"
              value={instruksi}
              onChange={(e) => setInstruksi(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-cream border border-border-soft text-sm"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          {feedback && (
            <p className="text-xs font-medium text-ink bg-mint px-3 py-1.5 rounded-lg">{feedback}</p>
          )}
          <button
            type="submit"
            disabled={running}
            className="ml-auto px-5 py-2.5 rounded-xl bg-sage hover:bg-sage-dark text-ink font-bold text-sm flex items-center gap-2 transition cursor-pointer disabled:opacity-50"
          >
            <Play className="w-4 h-4" />
            {running ? 'Agen AI Sedang Bekerja...' : 'Susun rencana restok'}
          </button>
        </div>
      </form>

      {/* Jejak Penalaran ReAct Agen AI Terbaru */}
      {rencanaList[0]?.log_agen_ai && (
        <div className="bg-ivory border border-border-soft rounded-2xl p-5 space-y-3">
          <h3 className="font-bold text-sm text-ink">
            Perhitungan agen ({rencanaList[0].kode_rencana})
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
            {rencanaList[0].log_agen_ai.map((step) => (
              <div
                key={step.step}
                className="bg-cream/80 border border-border-soft rounded-xl p-3 space-y-1.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sage-dark">Tahap {step.step}</span>
                  <code className="text-[11px] bg-mint px-1.5 py-0.5 rounded font-mono">
                    {step.tool}
                  </code>
                </div>
                <p className="text-ink-muted">{step.thought}</p>
                <p className="font-semibold text-ink">{step.observation}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Daftar Draf Split-PO & Gerbang Persetujuan Pemilik */}
      <div className="bg-ivory border border-border-soft rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-base flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-sage-dark" />
            Pesanan per pemasok
          </h3>
          <span className="text-xs text-ink-muted">{poList.length} PO</span>
        </div>

        {poList.length === 0 ? (
          <p className="text-sm text-ink-muted py-6 text-center">
            Belum ada draf PO. Klik &ldquo;Susun rencana restok&rdquo; di atas untuk menyusun draf
            Split-PO.
          </p>
        ) : (
          <div className="space-y-3">
            {poList.map((po) => (
              <div
                key={po.id}
                className="border border-border-soft rounded-2xl p-4 bg-cream/40 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-ink">{po.kode_po}</span>
                      <span className="text-xs px-2.5 py-0.5 rounded-full bg-mint text-ink font-semibold">
                        {{
                          PENDING_APPROVAL: 'Menunggu persetujuan',
                          APPROVED: 'Disetujui',
                          SENT_TO_SUPPLIER: 'Terkirim',
                          PARTIAL_RECEIVED: 'Diterima sebagian',
                          BACKORDER: 'Menunggu susulan',
                          COMPLETED: 'Selesai',
                          CANCELLED: 'Dibatalkan',
                        }[po.status] || po.status}
                      </span>
                    </div>
                    <p className="text-xs text-ink-muted mt-0.5">
                      Pemasok: <strong>{po.pemasok?.nama}</strong> (WA: {po.pemasok?.no_wa})
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-xs text-ink-muted">
                      Barang {formatRp(po.total_barang)} + Ongkir {formatRp(po.ongkos_kirim)}
                    </p>
                    <p className="font-bold text-base text-ink">{formatRp(po.total_biaya)}</p>
                  </div>
                </div>

                <div className="bg-ivory rounded-xl border border-border-soft p-3 text-xs space-y-1">
                  {po.items?.map((item) => (
                    <div key={item.id} className="flex justify-between">
                      <span>
                        {item.produk?.nama} &times; <strong>{item.jumlah_dipesan}</strong>
                      </span>
                      <span className="font-mono">{formatRp(item.subtotal)}</span>
                    </div>
                  ))}
                </div>

                {isOwner && po.status === 'PENDING_APPROVAL' && (
                  <div className="flex flex-wrap justify-end gap-2 pt-1">
                    <button
                      disabled={busyPoId !== null}
                      onClick={() => handleRevisePo(po.id)}
                      className="px-3.5 py-2 rounded-xl border border-border-soft bg-ivory hover:bg-red-50 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" /> Minta revisi
                    </button>
                    <button
                      disabled={busyPoId !== null}
                      onClick={() => handleApprovePo(po.id)}
                      className="px-4 py-2 rounded-xl bg-sage hover:bg-sage-dark text-ink text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <Send className="w-3.5 h-3.5" />
                      Setujui &amp; kirim ke pemasok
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
