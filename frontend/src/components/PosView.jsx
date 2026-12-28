import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Barcode,
  Camera,
  CheckCircle2,
  CreditCard,
  Minus,
  Plus,
  QrCode,
  Printer,
  RefreshCw,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch, formatRp } from '../api/client';
import { printReceipt } from '../utils/printReceipt';

const CATEGORIES = [
  { id: 'semua', label: 'Semua' },
  { id: 'frozen', label: 'Frozen Food' },
  { id: 'bahan_dapur', label: 'Bahan Dapur' },
  { id: 'sembako', label: 'Sembako' },
  { id: 'minuman', label: 'Minuman' },
];

export default function PosView({ products, user, onCheckoutSuccess }) {
  const [kategori, setKategori] = useState('semua');
  const [search, setSearch] = useState('');
  const [scanInput, setScanInput] = useState('');
  const [scanToast, setScanToast] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const videoRef = useRef(null);
  const scanInputRef = useRef(null);

  const [cart, setCart] = useState([]);
  const [diskon, setDiskon] = useState(0);
  const [metodeBayar, setMetodeBayar] = useState('tunai');
  const [uangDiterima, setUangDiterima] = useState('');
  const [noWa, setNoWa] = useState('');
  const [loading, setLoading] = useState(false);
  const [lastReceipt, setLastReceipt] = useState(null);
  const [qrisModal, setQrisModal] = useState(null);
  const [checkingQris, setCheckingQris] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const filtered = useMemo(() => {
    return products.filter((p) => {
      const matchCat = kategori === 'semua' || p.kategori === kategori;
      const q = search.trim().toLowerCase();
      const matchQ =
        !q ||
        p.nama.toLowerCase().includes(q) ||
        p.kode_barcode.toLowerCase().includes(q) ||
        String(p.id) === q;
      return matchCat && matchQ;
    });
  }, [products, kategori, search]);

  const addToCart = (product) => {
    if (product.total_stok <= 0) {
      setErrorMsg(`Stok ${product.nama} habis.`);
      return;
    }
    setErrorMsg('');
    setCart((prev) => {
      const existing = prev.find((i) => i.produk_id === product.id);
      if (existing) {
        if (existing.jumlah >= product.total_stok) return prev;
        return prev.map((i) =>
          i.produk_id === product.id ? { ...i, jumlah: i.jumlah + 1 } : i
        );
      }
      return [
        ...prev,
        {
          produk_id: product.id,
          nama: product.nama,
          harga_jual: product.harga_jual,
          satuan: product.satuan,
          max_stok: product.total_stok,
          jumlah: 1,
        },
      ];
    });
  };

  const handleScanCode = (rawCode) => {
    const code = rawCode.trim().replace(/^#/, '').toLowerCase();
    if (!code) return false;

    const found = products.find(
      (p) => p.kode_barcode.toLowerCase() === code || String(p.id) === code
    );

    if (found) {
      addToCart(found);
      setScanToast(`Scan OK: #${found.id} ${found.nama} (+1)`);
      setTimeout(() => setScanToast(''), 2500);
      return true;
    }
    setErrorMsg(`Barcode / ID "${rawCode}" tidak ditemukan.`);
    return false;
  };

  const handleScanSubmit = (e) => {
    e.preventDefault();
    if (handleScanCode(scanInput)) {
      setScanInput('');
    }
  };

  // Kamera QR/Barcode Scanner (menggunakan BarcodeDetector browser)
  useEffect(() => {
    if (!cameraOpen) return;
    let stream = null;
    let timer = null;
    setCameraError('');

    const startCamera = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        if ('BarcodeDetector' in window) {
          const detector = new window.BarcodeDetector({
            formats: ['qr_code', 'ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a'],
          });
          timer = setInterval(async () => {
            if (!videoRef.current || videoRef.current.readyState < 2) return;
            try {
              const codes = await detector.detect(videoRef.current);
              if (codes.length > 0 && codes[0].rawValue) {
                const ok = handleScanCode(codes[0].rawValue);
                if (ok) setCameraOpen(false);
              }
            } catch {
              // ignore frame detect errors
            }
          }, 350);
        } else {
          setCameraError(
            'Browser tidak mendukung BarcodeDetector kamera. Gunakan scanner USB atau ketik ID/Barcode di kotak scan.'
          );
        }
      } catch (err) {
        setCameraError('Tidak dapat mengakses kamera: ' + err.message);
      }
    };

    startCamera();
    return () => {
      if (timer) clearInterval(timer);
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, [cameraOpen]);

  const updateQty = (produkId, delta) => {
    setCart((prev) =>
      prev
        .map((i) => {
          if (i.produk_id !== produkId) return i;
          const next = i.jumlah + delta;
          if (next <= 0) return null;
          if (next > i.max_stok) return i;
          return { ...i, jumlah: next };
        })
        .filter(Boolean)
    );
  };

  const subtotal = cart.reduce((sum, i) => sum + i.harga_jual * i.jumlah, 0);
  const afterDiscount = Math.max(0, subtotal - Number(diskon || 0));
  const biayaQris = metodeBayar === 'qris' ? Math.round(afterDiscount * 0.007) : 0;
  const totalBayar = afterDiscount + biayaQris;
  const bayarTunai = Number(uangDiterima || 0);
  const kembalian = metodeBayar === 'tunai' ? Math.max(0, bayarTunai - totalBayar) : 0;

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await apiFetch('/pos/checkout', {
        method: 'POST',
        body: JSON.stringify({
          items: cart.map((i) => ({ produk_id: i.produk_id, jumlah: i.jumlah })),
          diskon: Number(diskon || 0),
          metode_bayar: metodeBayar,
          uang_diterima: metodeBayar === 'tunai' && bayarTunai > 0 ? bayarTunai : totalBayar,
          no_wa_pelanggan: noWa.trim() || null,
        }),
      });
      setLastReceipt(res);
      if (metodeBayar === 'qris') {
        setQrisModal({
          trx: res.data,
          kode_transaksi: res.data.kode_transaksi,
          total_bayar: res.data.total_bayar,
          biaya_admin: res.data.biaya_admin,
          qris_url: res.data.qris_url || res.midtrans?.qr_url,
          status_pembayaran: res.data.status_pembayaran,
          midtrans_error: res.midtrans?.ok === false ? res.midtrans?.raw?.status_message || res.midtrans?.message : null,
        });
      } else {
        printReceipt(res.data, user?.nama);
      }
      setCart([]);
      setDiskon(0);
      setUangDiterima('');
      setNoWa('');
      onCheckoutSuccess?.();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCheckQrisStatus = async () => {
    if (!qrisModal?.kode_transaksi) return;
    setCheckingQris(true);
    try {
      const res = await apiFetch(`/pos/qris-status/${qrisModal.kode_transaksi}`);
      setQrisModal((prev) => {
        const updated = {
          ...prev,
          status_pembayaran: res.status_pembayaran,
          trx: prev.trx ? { ...prev.trx, status_pembayaran: res.status_pembayaran } : null,
        };
        if (res.status_pembayaran === 'paid' && updated.trx) {
          printReceipt(updated.trx, user?.nama);
        }
        return updated;
      });
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setCheckingQris(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Katalog & Scanner */}
      <div className="lg:col-span-8 space-y-4">
        {/* Bar Scan Barcode/QR Batang */}
        <div className="bg-ivory border border-border-soft rounded-2xl p-4 shadow-xs space-y-3">
          <form onSubmit={handleScanSubmit} className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Barcode className="w-4 h-4 text-sage-dark absolute left-3.5 top-3" />
              <input
                ref={scanInputRef}
                type="text"
                value={scanInput}
                onChange={(e) => setScanInput(e.target.value)}
                placeholder="Scan QR / Barcode batang atau ketik ID Produk (mis. 1 atau 8991001001) + Enter..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-mint/40 border border-sage/50 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-sage"
                autoFocus
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-sage hover:bg-sage-dark text-ink font-bold text-xs cursor-pointer shrink-0"
            >
              Tambah Scan
            </button>
            <button
              type="button"
              onClick={() => setCameraOpen(true)}
              className="px-4 py-2.5 rounded-xl bg-cream border border-border-soft hover:bg-mint text-ink font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              <Camera className="w-4 h-4 text-sage-dark" /> Scan Kamera
            </button>
          </form>

          {scanToast && (
            <div className="px-3 py-1.5 rounded-lg bg-mint border border-sage/40 text-xs font-semibold text-ink">
              {scanToast}
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 border-t border-border-soft/60">
            <div className="flex flex-wrap gap-1.5">
              {CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setKategori(c.id)}
                  className={`px-3 py-1 rounded-xl text-xs font-semibold transition cursor-pointer ${
                    kategori === c.id
                      ? 'bg-sage text-ink shadow-xs'
                      : 'bg-cream text-ink-muted hover:bg-mint'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter nama / ID..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-cream/70 border border-border-soft text-xs focus:outline-none focus:ring-2 focus:ring-sage"
              />
            </div>
          </div>
        </div>

        {/* Grid Produk */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((p) => {
            const outOfStock = p.total_stok <= 0;
            const inCart = cart.find((i) => i.produk_id === p.id)?.jumlah || 0;
            return (
              <button
                key={p.id}
                disabled={outOfStock}
                onClick={() => addToCart(p)}
                className={`group text-left bg-ivory border rounded-2xl overflow-hidden transition flex flex-col justify-between cursor-pointer shadow-xs ${
                  outOfStock
                    ? 'border-border-soft opacity-50 cursor-not-allowed'
                    : inCart > 0
                      ? 'border-sage ring-2 ring-sage/40'
                      : 'border-border-soft hover:border-sage hover:shadow-sm'
                }`}
              >
                <div>
                  <div className="relative h-32 w-full bg-cream/80 overflow-hidden border-b border-border-soft">
                    <img
                      src={p.gambar_url || '/images/products/tepung.svg'}
                      alt={p.nama}
                      className="w-full h-full object-contain p-2 transition-transform duration-300 group-hover:scale-105"
                    />
                    <span className="absolute top-2.5 left-2.5 text-[10px] font-bold uppercase tracking-wide px-2.5 py-0.5 rounded-full bg-mint/95 text-ink border border-sage/30">
                      {p.kategori.replace('_', ' ')}
                    </span>
                    <span className="absolute bottom-2 right-2.5 text-[10px] font-bold px-2 py-0.5 rounded-md bg-ivory/90 text-ink border border-border-soft font-mono">
                      ID #{p.id}
                    </span>
                    {inCart > 0 && (
                      <span className="absolute top-2.5 right-2.5 text-[11px] font-bold px-2 py-0.5 rounded-full bg-sage text-ink shadow-xs">
                        {inCart}x di keranjang
                      </span>
                    )}
                  </div>

                  <div className="p-3.5 pb-2">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[11px] font-mono text-ink-muted flex items-center gap-1">
                        <Barcode className="w-3 h-3" /> {p.kode_barcode}
                      </span>
                      {p.nearest_ed && (
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-cream text-ink-muted">
                          ED {p.nearest_ed}
                        </span>
                      )}
                    </div>
                    <h3 className="font-semibold text-sm text-ink leading-snug line-clamp-2 min-h-[2.5rem]">
                      {p.nama}
                    </h3>
                  </div>
                </div>

                <div className="px-3.5 pb-3.5 pt-2 border-t border-border-soft/70 flex items-center justify-between">
                  <div>
                    <span className="block font-bold text-base text-ink leading-none">
                      {formatRp(p.harga_jual)}
                    </span>
                    <span className="text-[11px] text-ink-muted mt-1 block">
                      Stok:{' '}
                      <strong className={p.stok_menipis ? 'text-amber-700' : 'text-ink'}>
                        {p.total_stok}
                      </strong>{' '}
                      {p.satuan}
                    </span>
                  </div>
                  <span className="w-8 h-8 rounded-xl bg-sage/30 group-hover:bg-sage text-ink flex items-center justify-center transition">
                    <Plus className="w-4 h-4" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Keranjang Kasir */}
      <div className="lg:col-span-4 space-y-4">
        <div className="bg-ivory border border-border-soft rounded-2xl p-5 shadow-xs space-y-4 sticky top-4">
          <div className="flex items-center justify-between border-b border-border-soft pb-3">
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-5 h-5 text-sage-dark" />
              <h2 className="font-bold text-base">Keranjang Kasir</h2>
            </div>
            {cart.length > 0 && (
              <button
                onClick={() => setCart([])}
                className="text-xs text-ink-muted hover:text-red-700 flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Kosongkan
              </button>
            )}
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {cart.length === 0 ? (
            <div className="py-10 text-center text-sm text-ink-muted">
              Scan barcode batang / ID produk atau klik barang untuk memulai transaksi FEFO.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
              {cart.map((item) => (
                <div
                  key={item.produk_id}
                  className="flex items-center justify-between gap-2 bg-cream/60 rounded-xl p-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold truncate">
                      <span className="font-mono text-ink-muted mr-1">#{item.produk_id}</span>
                      {item.nama}
                    </p>
                    <p className="text-[11px] text-ink-muted">
                      {formatRp(item.harga_jual)} × {item.jumlah}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => updateQty(item.produk_id, -1)}
                      className="w-6 h-6 rounded-lg bg-ivory border border-border-soft flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="text-xs font-bold w-5 text-center">{item.jumlah}</span>
                    <button
                      onClick={() => updateQty(item.produk_id, 1)}
                      className="w-6 h-6 rounded-lg bg-ivory border border-border-soft flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-2.5 pt-3 border-t border-border-soft text-sm">
            <div className="flex justify-between text-ink-muted">
              <span>Subtotal</span>
              <span>{formatRp(subtotal)}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-ink-muted">Diskon (Rp)</span>
              <input
                type="number"
                min="0"
                value={diskon}
                onChange={(e) => setDiskon(e.target.value)}
                className="w-28 px-2.5 py-1 rounded-lg bg-cream border border-border-soft text-right text-xs"
              />
            </div>

            {metodeBayar === 'qris' && (
              <div className="flex justify-between text-xs text-ink-muted bg-mint/60 px-2.5 py-1.5 rounded-lg">
                <span>Pajak / Biaya QRIS (0,7%)</span>
                <span className="font-semibold text-ink">{formatRp(biayaQris)}</span>
              </div>
            )}

            <div className="flex justify-between font-bold text-base pt-1">
              <span>Total Bayar</span>
              <span>{formatRp(totalBayar)}</span>
            </div>

            {/* Hanya 2 metode pembayaran: Tunai & QRIS Midtrans */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setMetodeBayar('tunai')}
                className={`py-2 rounded-xl text-xs font-bold uppercase cursor-pointer transition ${
                  metodeBayar === 'tunai'
                    ? 'bg-sage text-ink shadow-xs'
                    : 'bg-cream text-ink-muted hover:bg-mint'
                }`}
              >
                Tunai
              </button>
              <button
                type="button"
                onClick={() => setMetodeBayar('qris')}
                className={`py-2 rounded-xl text-xs font-bold uppercase flex items-center justify-center gap-1.5 cursor-pointer transition ${
                  metodeBayar === 'qris'
                    ? 'bg-sage text-ink shadow-xs'
                    : 'bg-cream text-ink-muted hover:bg-mint'
                }`}
              >
                <QrCode className="w-3.5 h-3.5" /> QRIS (+0,7%)
              </button>
            </div>

            {metodeBayar === 'tunai' && (
              <div className="space-y-1.5">
                <input
                  type="number"
                  placeholder="Uang diterima (opsional)"
                  value={uangDiterima}
                  onChange={(e) => setUangDiterima(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-cream border border-border-soft text-xs"
                />
                {totalBayar > 0 && (
                  <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setUangDiterima(String(totalBayar))}
                      className="py-1 rounded-lg bg-cream hover:bg-mint border border-border-soft font-semibold cursor-pointer"
                    >
                      Uang Pas
                    </button>
                    <button
                      type="button"
                      onClick={() => setUangDiterima('50000')}
                      className="py-1 rounded-lg bg-cream hover:bg-mint border border-border-soft font-semibold cursor-pointer"
                    >
                      Rp 50rb
                    </button>
                    <button
                      type="button"
                      onClick={() => setUangDiterima('100000')}
                      className="py-1 rounded-lg bg-cream hover:bg-mint border border-border-soft font-semibold cursor-pointer"
                    >
                      Rp 100rb
                    </button>
                  </div>
                )}
                {bayarTunai > 0 && (
                  <div className="flex justify-between text-xs text-ink-muted">
                    <span>Kembalian</span>
                    <strong className="text-ink">{formatRp(kembalian)}</strong>
                  </div>
                )}
              </div>
            )}

            <input
              type="text"
              placeholder="No. WA Pelanggan (opsional, kirim struk)"
              value={noWa}
              onChange={(e) => setNoWa(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-cream border border-border-soft text-xs"
            />

            <button
              disabled={cart.length === 0 || loading}
              onClick={handleCheckout}
              className="w-full py-3 rounded-xl bg-sage hover:bg-sage-dark text-ink font-bold text-sm flex items-center justify-center gap-2 transition disabled:opacity-50 cursor-pointer"
            >
              {metodeBayar === 'qris' ? <QrCode className="w-4 h-4" /> : <CreditCard className="w-4 h-4" />}
              {loading
                ? 'Memproses...'
                : metodeBayar === 'qris'
                  ? 'Generate QRIS Midtrans'
                  : 'Bayar Tunai & Potong FEFO'}
            </button>
          </div>

          {lastReceipt && (
            <div className="p-3.5 rounded-xl bg-mint border border-sage/50 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-bold text-ink">
                  <CheckCircle2 className="w-4 h-4 text-sage-dark" />
                  <span>{lastReceipt.data?.kode_transaksi}</span>
                </div>
                <button
                  type="button"
                  onClick={() => printReceipt(lastReceipt.data, user?.nama)}
                  className="px-2.5 py-1 rounded-lg bg-ivory border border-border-soft hover:bg-sage/30 font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Cetak Nota
                </button>
              </div>
              <div className="space-y-1 text-ink-muted">
                {lastReceipt.fefo_logs?.map((log, idx) => (
                  <div key={idx}>
                    <strong>{log.produk}</strong>:{' '}
                    {log.potongan_batch
                      .map((b) => `${b.kode_batch} (-${b.jumlah}, ED ${b.tanggal_kadaluwarsa || '-'})`)
                      .join(', ')}
                  </div>
                ))}
                {lastReceipt.supplier_alerts?.length > 0 && (
                  <div className="pt-1.5 mt-1.5 border-t border-sage/30 text-amber-800 font-semibold">
                    {lastReceipt.supplier_alerts.map((sa, idx) => (
                      <div key={idx}>
                        Stok {sa.produk} menipis &rarr; WA otomatis ke {sa.pemasok} ({sa.no_wa})
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modal Kamera Scan Barcode/QR */}
      {cameraOpen && (
        <div className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4">
          <div className="bg-ivory border border-border-soft rounded-3xl p-5 w-full max-w-md space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base flex items-center gap-2">
                <Camera className="w-5 h-5 text-sage-dark" />
                Scan QR / Barcode Batang Produk
              </h3>
              <button
                onClick={() => setCameraOpen(false)}
                className="w-8 h-8 rounded-xl bg-cream flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <video
              ref={videoRef}
              className="w-full h-60 bg-ink/10 rounded-2xl object-cover"
              playsInline
              muted
            />
            {cameraError && (
              <p className="text-xs text-amber-800 bg-amber-50 p-3 rounded-xl">{cameraError}</p>
            )}
            <p className="text-xs text-ink-muted text-center">
              Arahkan kamera ke QR / barcode batang pada produk untuk otomatis masuk ke keranjang.
            </p>
          </div>
        </div>
      )}

      {/* Modal Midtrans Direct QRIS */}
      {qrisModal && (
        <div className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4">
          <div className="bg-ivory border border-border-soft rounded-3xl p-6 w-full max-w-sm space-y-4 text-center">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-mint text-ink">
                Midtrans Direct QRIS
              </span>
              <button
                onClick={() => setQrisModal(null)}
                className="w-8 h-8 rounded-xl bg-cream flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <p className="text-xs text-ink-muted">{qrisModal.kode_transaksi}</p>
              <p className="text-2xl font-bold text-ink mt-0.5">
                {formatRp(qrisModal.total_bayar)}
              </p>
              <p className="text-[11px] text-ink-muted">
                Termasuk biaya QRIS 0,7% ({formatRp(qrisModal.biaya_admin)})
              </p>
            </div>

            {qrisModal.qris_url ? (
              <div className="bg-white p-3 rounded-2xl border border-border-soft inline-block mx-auto">
                <img
                  src={qrisModal.qris_url}
                  alt="QRIS Midtrans"
                  className="w-52 h-52 object-contain mx-auto"
                />
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-amber-50 text-amber-800 text-xs">
                {qrisModal.midtrans_error || 'QRIS image belum tersedia.'}
              </div>
            )}

            <div className="flex items-center justify-center gap-2 text-xs">
              <span>Status:</span>
              <span
                className={`px-2.5 py-0.5 rounded-full font-bold uppercase ${
                  qrisModal.status_pembayaran === 'paid'
                    ? 'bg-sage text-ink'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {qrisModal.status_pembayaran}
              </span>
            </div>

            <div className="flex gap-2">
              <button
                onClick={handleCheckQrisStatus}
                disabled={checkingQris}
                className="flex-1 py-2.5 rounded-xl bg-sage hover:bg-sage-dark text-ink font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checkingQris ? 'animate-spin' : ''}`} />
                {checkingQris ? 'Mengecek...' : 'Cek Status'}
              </button>
              <button
                type="button"
                onClick={() => printReceipt(qrisModal.trx, user?.nama)}
                className="px-4 py-2.5 rounded-xl bg-cream border border-border-soft hover:bg-mint text-ink font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Nota
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
