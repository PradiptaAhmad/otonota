import type { SubmitEvent } from 'react';
import type { AnalisisMingguan, KandidatRestock, Produk } from '../api/types';
import { useState } from 'react';
import { Barcode, Bot, Camera, Search, ImagePlus, PackagePlus, Save, Send, Sparkles, X } from 'lucide-react';
import { createProductForm } from '../utils/productForm';
import BarcodeScanner from './BarcodeScanner';
import { apiFetch, errorMessage, formatRp } from '../api/client';

type ScanTarget = { mode: 'new' } | { mode: 'edit'; product: Produk };
type EditableField = 'kode_barcode' | 'nama';
type ProductEdit = Partial<Pick<Produk, EditableField>> & {
  gambarFile?: File;
  previewUrl?: string;
};

function createProductWithImage(): ReturnType<typeof createProductForm> & { gambar: File | null } {
  return { ...createProductForm(), gambar: null };
}

interface Props {
  isOwner: boolean;
  products: Produk[];
  onRefresh: () => void;
}

export default function KelolaProdukView({ isOwner, products, onRefresh }: Props) {
  const [filter, setFilter] = useState('');
  const [low, setLow] = useState(false);
  const [adding, setAdding] = useState(false);
  const [opened, setOpened] = useState<number | null>(null);
  const rows = products.filter(
    (p) =>
      (!low || p.stok_menipis) &&
      [p.nama, p.kode_barcode, p.id].join(' ').toLowerCase().includes(filter.toLowerCase().trim()),
  );
  const [edits, setEdits] = useState<Record<number, ProductEdit>>({});
  const [savingId, setSavingId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [aiAnalysis, setAiAnalysis] = useState<AnalisisMingguan | null>(null);
  const [loadingAi, setLoadingAi] = useState(false);
  const [skippedRestockIds, setSkippedRestockIds] = useState<number[]>([]);
  const [orderingId, setOrderingId] = useState<number | null>(null);

  const [scanTarget, setScanTarget] = useState<ScanTarget | null>(null);

  const [newProd, setNewProd] = useState(createProductWithImage);

  const getEdit = (p: Produk, field: EditableField) => edits[p.id]?.[field] ?? p[field] ?? '';
  const setEdit = <K extends keyof ProductEdit>(id: number, field: K, val: ProductEdit[K]) => {
    setEdits((prev) => ({
      ...prev,
      [id]: { ...(prev[id] || {}), [field]: val },
    }));
  };

  const handleSaveProduct = async (p: Produk, overrideBarcode?: string) => {
    setSavingId(p.id);
    setFeedback('');
    setError('');
    try {
      const form = new FormData();
      form.append('kode_barcode', overrideBarcode ?? getEdit(p, 'kode_barcode'));
      form.append('nama', getEdit(p, 'nama'));
      const file = edits[p.id]?.gambarFile;
      if (file) form.append('gambar', file);

      const res = await apiFetch(`/produk/${p.id}/manage`, {
        method: 'POST',
        body: form,
      });
      setFeedback(res.message);
      setEdits((prev) => {
        const copy = { ...prev };
        delete copy[p.id];
        return copy;
      });
      onRefresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSavingId(null);
    }
  };

  const handleBarcode = (code: string) => {
    if (!scanTarget) return;
    const scanned = code.trim();
    setScanTarget(null);
    if (scanTarget.mode === 'new') {
      setNewProd((prev) => ({ ...prev, kode_barcode: scanned }));
      setFeedback(`Barcode ${scanned} ditempelkan ke form produk baru.`);
    } else {
      setEdit(scanTarget.product.id, 'kode_barcode', scanned);
      void handleSaveProduct(scanTarget.product, scanned);
    }
  };

  const handleAddProduct = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFeedback('');
    setError('');
    try {
      const form = new FormData();
      form.append('kode_barcode', newProd.kode_barcode);
      form.append('nama', newProd.nama);
      form.append('kategori', newProd.kategori);
      form.append('satuan', newProd.satuan);
      form.append('harga_jual', newProd.harga_jual);
      form.append('hpp_rata_rata', newProd.hpp_rata_rata);
      form.append('stok_awal', newProd.stok_awal);
      if (newProd.tanggal_kadaluwarsa) {
        form.append('tanggal_kadaluwarsa', newProd.tanggal_kadaluwarsa);
      }
      if (newProd.gambar) {
        form.append('gambar', newProd.gambar);
      }

      const res = await apiFetch('/produk', {
        method: 'POST',
        body: form,
      });
      setFeedback(res.message);
      setAdding(false);
      setNewProd(createProductWithImage());
      onRefresh();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const handleRunAiWeekly = async () => {
    setLoadingAi(true);
    setError('');
    try {
      const res = await apiFetch<AnalisisMingguan>('/produk/ai-weekly-analysis');
      setAiAnalysis(res);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoadingAi(false);
    }
  };

  const handleOrderToSupplier = async (item: KandidatRestock) => {
    if (!isOwner || orderingId !== null) return;
    const confirmed = window.confirm(
      `Pesan ${item.rekomendasi_qty} × ${item.nama} dari ${item.pemasok_utama || 'pemasok'}? PO akan langsung dikirim lewat WhatsApp.`
    );
    if (!confirmed) return;
    setOrderingId(item.produk_id);
    setFeedback('');
    setError('');
    try {
      const res = await apiFetch(`/produk/${item.produk_id}/request-restock`, {
        method: 'POST',
        body: JSON.stringify({ jumlah: item.rekomendasi_qty }),
      });
      setFeedback(res.message);
      setSkippedRestockIds((prev) => [...prev, item.produk_id]);
      onRefresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setOrderingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div className="p-3 rounded-xl bg-mint border border-sage/40 text-xs font-semibold text-ink">
          {feedback}
        </div>
      )}
      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-800">
          {error}
        </div>
      )}

      <div className="row wrap stock-tools">
        <div className="search flex-1">
          <Search size={19} />
          <input
            type="search"
            placeholder="Cari nama atau barcode"
            aria-label="Cari produk"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </div>
        <button aria-pressed={low} className={low ? 'chip on' : 'chip'} onClick={() => setLow(!low)}>
          Stok menipis ({products.filter((p) => p.stok_menipis).length})
        </button>
        <button className="primary" onClick={() => setAdding(!adding)}>
          <PackagePlus />
          {adding ? 'Batal' : 'Tambah produk'}
        </button>
      </div>
      {/* Tambah Produk Baru (Gudang & Pemilik) */}
      {adding && (
        <form
          onSubmit={handleAddProduct}
          className="bg-ivory border border-border-soft rounded-2xl p-5 space-y-3"
        >
          <h2 className="font-bold text-base flex items-center gap-2">
            <PackagePlus className="w-5 h-5 text-sage-dark" />
            Tambah produk baru
          </h2>
          <div className="grid items-end grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
            <div>
              <b>Barcode</b>
              <div className="flex gap-1.5 mt-1">
                <input
                  aria-label="Barcode"
                  required
                  placeholder="QR / Barcode Batang"
                  value={newProd.kode_barcode}
                  onChange={(e) => setNewProd({ ...newProd, kode_barcode: e.target.value })}
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-cream border border-border-soft font-mono"
                />
                <button
                  type="button"
                  onClick={() => {
                    setScanTarget({ mode: 'new' });
                  }}
                  title="Buka Kamera Scan QR/Barcode"
                  className="px-2.5 py-2 rounded-xl bg-mint hover:bg-sage/50 border border-sage/30 text-ink flex items-center justify-center cursor-pointer shrink-0"
                >
                  <Camera className="w-4 h-4 text-sage-dark" />
                </button>
              </div>
            </div>
            <label>
              Nama produk
              <input
                required
                placeholder="Nama Produk"
                value={newProd.nama}
                onChange={(e) => setNewProd({ ...newProd, nama: e.target.value })}
                className="px-3 py-2 rounded-xl bg-cream border border-border-soft"
              />
            </label>
            <label>
              Kategori
              <select
                value={newProd.kategori}
                onChange={(e) => setNewProd({ ...newProd, kategori: e.target.value })}
                className="px-3 py-2 rounded-xl bg-cream border border-border-soft"
              >
                <option value="frozen">Frozen Food</option>
                <option value="bahan_dapur">Bahan Dapur</option>
                <option value="sembako">Sembako</option>
                <option value="minuman">Minuman</option>
                <option value="lainnya">Lainnya</option>
              </select>
            </label>
            <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-cream border border-dashed border-sage cursor-pointer truncate">
              <ImagePlus className="w-4 h-4 text-sage-dark shrink-0" />
              <span className="truncate">
                {newProd.gambar ? newProd.gambar.name : 'Upload Gambar Produk'}
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setNewProd({ ...newProd, gambar: e.target.files?.[0] || null })}
                className="hidden"
              />
            </label>
            <label>
              Harga jual (Rp)
              <input
                required
                type="number"
                placeholder="Harga Jual (Rp)"
                value={newProd.harga_jual}
                onChange={(e) => setNewProd({ ...newProd, harga_jual: e.target.value })}
                className="px-3 py-2 rounded-xl bg-cream border border-border-soft"
              />
            </label>
            <label>
              HPP awal (Rp)
              <input
                required
                type="number"
                placeholder="HPP Awal (Rp)"
                value={newProd.hpp_rata_rata}
                onChange={(e) => setNewProd({ ...newProd, hpp_rata_rata: e.target.value })}
                className="px-3 py-2 rounded-xl bg-cream border border-border-soft"
              />
            </label>
            <label>
              Stok awal
              <input
                type="number"
                placeholder="Stok Awal"
                value={newProd.stok_awal}
                onChange={(e) => setNewProd({ ...newProd, stok_awal: e.target.value })}
                className="px-3 py-2 rounded-xl bg-cream border border-border-soft"
              />
            </label>
            <label>
              Kedaluwarsa batch awal
              <input
                type="date"
                value={newProd.tanggal_kadaluwarsa}
                onChange={(e) => setNewProd({ ...newProd, tanggal_kadaluwarsa: e.target.value })}
                className="px-3 py-2 rounded-xl bg-cream border border-border-soft"
              />
            </label>
            <button
              type="submit"
              className="py-2 rounded-xl bg-sage hover:bg-sage-dark text-ink font-bold cursor-pointer"
            >
              + Simpan Produk Baru
            </button>
          </div>
        </form>
      )}

      <section className="card">
        <div className="row spread mb-4">
          <h2>
            <Barcode size={20} />
            Daftar produk
          </h2>
          <span className="tag">{rows.length} produk</span>
        </div>
        {!rows.length && <p>Produk tidak ditemukan.</p>}
        <div className="table-head stock-grid">
          <span>Produk</span>
          <span>Stok</span>
          <span>Harga jual</span>
          <span>Kedaluwarsa terdekat</span>
          <span />
        </div>
        {rows.map((p) => {
          const previewUrl = edits[p.id]?.previewUrl || p.gambar_url || '/images/products/tepung.svg';
          return (
            <div key={p.id} className="stock-line">
              <button
                className="oto-row stock-grid"
                aria-expanded={opened === p.id}
                onClick={() => setOpened(opened === p.id ? null : p.id)}
              >
                <span className="row">
                  <img className="pic" alt="" src={previewUrl} />
                  <span>
                    {p.nama}
                    <small>{p.kode_barcode}</small>
                  </span>
                </span>
                <span>
                  <span className={p.stok_menipis ? 'tag amber' : 'tag'}>
                    {p.total_stok} {p.satuan}
                  </span>
                </span>
                <span>{formatRp(p.harga_jual)}</span>
                <small>{p.nearest_ed || 'Belum tercatat'}</small>
                <span className="text-sage-dark">{opened === p.id ? 'Tutup' : 'Kelola'}</span>
              </button>
              {opened === p.id && (
                <div className="stack role">
                  <div className="row wrap">
                    <div className="w-24 shrink-0 space-y-2">
                      <img
                        src={previewUrl}
                        alt={p.nama}
                        className="w-24 h-24 object-contain rounded-xl bg-ivory border border-border-soft p-1.5"
                      />
                      <label className="block text-center py-1 px-2 rounded-lg bg-mint hover:bg-sage/50 text-[11px] font-semibold cursor-pointer">
                        Ganti Foto
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            setEdit(p.id, 'gambarFile', file);
                            setEdit(p.id, 'previewUrl', URL.createObjectURL(file));
                          }}
                        />
                      </label>
                    </div>

                    <div className="flex-1 min-w-0 space-y-2 text-xs">
                      <div className="row spread wrap">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-[11px] px-2 py-0.5 rounded bg-mint">
                            ID #{p.id}
                          </span>
                          {p.total_stok < 10 && (
                            <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-800 border border-red-200 font-bold text-[10px]">
                              Segera Restock
                            </span>
                          )}
                        </div>
                        <span className="text-ink-muted">
                          Stok:{' '}
                          <strong className={p.total_stok < 10 ? 'text-red-700' : ''}>
                            {p.total_stok}
                          </strong>{' '}
                          • {formatRp(p.harga_jual)}
                        </span>
                      </div>

                      <input
                        aria-label="Nama produk"
                        value={getEdit(p, 'nama')}
                        onChange={(e) => setEdit(p.id, 'nama', e.target.value)}
                        className="w-full px-3 py-1.5 rounded-xl bg-ivory border border-border-soft font-semibold"
                      />

                      <div className="row wrap">
                        <input
                          aria-label="Barcode"
                          value={getEdit(p, 'kode_barcode')}
                          onChange={(e) => setEdit(p.id, 'kode_barcode', e.target.value)}
                          placeholder="QR / Barcode Batang"
                          className="grow basis-36 px-3 py-1.5 rounded-xl bg-ivory border border-border-soft font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setScanTarget({ mode: 'edit', product: p });
                          }}
                          title="Scan QR/Barcode pakai Kamera & Tempel Otomatis"
                          className="px-2.5 py-1.5 rounded-xl bg-mint hover:bg-sage/50 border border-sage/30 text-ink flex items-center justify-center cursor-pointer shrink-0"
                        >
                          <Camera className="w-4 h-4 text-sage-dark" />
                        </button>
                        <button
                          type="button"
                          disabled={savingId === p.id}
                          onClick={() => handleSaveProduct(p)}
                          className="px-3 py-1.5 rounded-xl bg-sage hover:bg-sage-dark text-ink font-bold flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <Save className="w-3.5 h-3.5" />
                          {savingId === p.id ? '...' : 'Simpan'}
                        </button>
                      </div>
                    </div>
                  </div>
                  {p.batches?.length > 0 && (
                    <div>
                      <b>Rincian batch</b>
                      {p.batches.map((b) => (
                        <div className="row spread wrap mt-2" key={b.id}>
                          <small>{b.kode_batch}</small>
                          <span>
                            {b.jumlah_sisa} {p.satuan}
                          </span>
                          <span>{b.tanggal_kadaluwarsa?.slice(0, 10) || 'Tanpa tanggal'}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </section>
      {/* Panel Analisis Penjualan */}
      <div className="bg-ivory border border-border-soft rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-base flex items-center gap-2">
              <Bot className="w-5 h-5 text-sage-dark" />
              Analisis Penjualan
            </h2>
          </div>
          <button
            type="button"
            onClick={handleRunAiWeekly}
            disabled={loadingAi}
            className="px-4 py-2 rounded-xl bg-sage hover:bg-sage-dark text-ink font-bold text-xs flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            {loadingAi ? 'Menganalisis...' : 'Analisis 7 hari terakhir'}
          </button>
        </div>

        {aiAnalysis && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl bg-cream/70 border border-border-soft space-y-1">
                <p className="font-bold text-ink">Recap 1 Minggu Terakhir</p>
                <p className="text-ink-muted leading-relaxed">{aiAnalysis.recap_analisis}</p>
              </div>
              <div className="p-3.5 rounded-xl bg-mint/60 border border-sage/30 space-y-1">
                <p className="font-bold text-ink">Perkiraan Penjualan Saat Ini</p>
                <p className="text-ink-muted leading-relaxed">{aiAnalysis.perkiraan_penjualan}</p>
              </div>
              <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 space-y-1">
                <p className="font-bold text-amber-900">Kendala &amp; Risiko</p>
                <p className="text-amber-800 leading-relaxed">{aiAnalysis.kendala}</p>
              </div>
            </div>

            {aiAnalysis.kandidat_restock?.length > 0 && (
              <div className="space-y-2">
                <p className="font-bold text-ink">
                  Rekomendasi pemesanan
                </p>
                <div className="space-y-2">
                  {aiAnalysis.kandidat_restock
                    .filter((i) => !skippedRestockIds.includes(i.produk_id))
                    .map((item) => (
                      <div
                        key={item.produk_id}
                        className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-cream/50 border border-border-soft"
                      >
                        <div>
                          <span className="font-bold text-sm text-ink">{item.nama}</span>
                          {item.stok < 10 && (
                            <span className="ml-2 px-2 py-0.5 rounded-full bg-red-100 text-red-800 font-bold text-[10px]">
                              Segera Restock (Sisa {item.stok})
                            </span>
                          )}
                          <p className="text-ink-muted mt-0.5">
                            Terjual 7 hari: {item.terjual_7_hari} • Habis dlm ~{item.estimasi_habis_hari}{' '}
                            hari • Saran pesan: <strong>{item.rekomendasi_qty}</strong> ke{' '}
                            {item.pemasok_utama || 'Supplier'}
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setSkippedRestockIds((prev) => [...prev, item.produk_id])}
                            className="px-3 py-1.5 rounded-lg bg-ivory border border-border-soft hover:bg-cream font-semibold cursor-pointer"
                          >
                            Jangan Restock
                          </button>
                          {isOwner && (
                            <button
                              type="button"
                              disabled={orderingId !== null}
                              onClick={() => handleOrderToSupplier(item)}
                              className="px-3.5 py-1.5 rounded-lg bg-sage hover:bg-sage-dark text-ink font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Send className="w-3.5 h-3.5" />
                              {orderingId === item.produk_id ? 'Mengirim...' : 'Pesan ke Supplier (WA)'}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal Kamera Scan QR/Barcode untuk Tempel Otomatis */}
      {scanTarget && (
        <div className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4">
          <div className="bg-ivory border border-border-soft rounded-3xl p-5 w-full max-w-md space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base flex items-center gap-2">
                <Camera className="w-5 h-5 text-sage-dark" />
                {scanTarget.mode === 'new'
                  ? 'Scan QR / Barcode Produk Baru'
                  : `Scan QR untuk #${scanTarget.product?.id} ${scanTarget.product?.nama}`}
              </h3>
              <button
                aria-label="Tutup kamera"
                onClick={() => setScanTarget(null)}
                className="w-8 h-8 rounded-xl bg-cream flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <BarcodeScanner
              onScan={handleBarcode}
              unsupportedMessage="Browser ini belum mendukung pemindaian. Masukkan barcode secara manual."
            />
            <p className="text-xs text-ink-muted text-center">
              Arahkan kamera ke QR / barcode batang — kode akan otomatis ditempelkan ke produk ini.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
