import { hasExpiredStock } from '../utils/fefo';
import ProductCard from './ProductCard';
import BarcodeScanner from './BarcodeScanner';
import { calculatePayment } from '../utils/payment';
import type { CheckoutResponse, Pengguna, Produk } from '../api/types';
import { type SubmitEvent, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ScanBarcode,
  Camera,
  CheckCircle2,
  Banknote,
  Minus,
  Plus,
  Printer,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch, errorMessage, formatRp } from '../api/client';
import { printReceipt } from '../utils/printReceipt';

const CATEGORIES = [
  { id: 'semua', label: 'Semua' },
  { id: 'frozen', label: 'Frozen Food' },
  { id: 'bahan_dapur', label: 'Bahan Dapur' },
  { id: 'sembako', label: 'Sembako' },
  { id: 'minuman', label: 'Minuman' },
];

interface CartItem extends Pick<Produk, 'nama' | 'harga_jual' | 'satuan'> {
  produk_id: number;
  max_stok: number;
  jumlah: number;
}

interface Props {
  products: Produk[];
  user: Pengguna;
  onCheckoutSuccess: () => void;
}

export default function PosView({ products, user, onCheckoutSuccess }: Props) {
  const [kategori, setKategori] = useState('semua');
  const [search, setSearch] = useState('');
  const [payment, setPayment] = useState(false);
  const basketRef = useRef<HTMLDivElement>(null);
  const [scanToast, setScanToast] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const scanInputRef = useRef<HTMLInputElement>(null);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [diskon, setDiskon] = useState('0');
  const [uangDiterima, setUangDiterima] = useState('');
  const [noWa, setNoWa] = useState('');
  const [loading, setLoading] = useState(false);
  const [lastReceipt, setLastReceipt] = useState<CheckoutResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const filtered = useMemo(() => {
    return products.filter((p) => {
      const matchCat = kategori === 'semua' || p.kategori === kategori;
      const q = search.trim().toLowerCase();
      const matchQ =
        !q ||
        p.nama.toLowerCase().includes(q) ||
        String(p.kode_barcode || '')
          .toLowerCase()
          .includes(q) ||
        String(p.id) === q;
      return matchCat && matchQ;
    });
  }, [products, kategori, search]);

  const addToCart = (product: Produk) => {
    if (hasExpiredStock(product)) {
      setErrorMsg('Periksa batch kedaluwarsa untuk ' + product.nama + ' sebelum menjualnya.');
      return;
    }
    if (product.total_stok <= 0) {
      setErrorMsg(`Stok ${product.nama} habis.`);
      return;
    }
    setErrorMsg('');
    setPayment(false);
    setCart((prev) => {
      const existing = prev.find((i) => i.produk_id === product.id);
      if (existing) {
        if (existing.jumlah >= product.total_stok) return prev;
        return prev.map((i) => (i.produk_id === product.id ? { ...i, jumlah: i.jumlah + 1 } : i));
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

  const handleScanCode = (rawCode: string) => {
    const code = rawCode.trim().replace(/^#/, '').toLowerCase();
    if (!code) return false;

    const found = products.find(
      (p) => String(p.kode_barcode || '').toLowerCase() === code || String(p.id) === code,
    );

    if (found && hasExpiredStock(found)) {
      setErrorMsg('Periksa batch kedaluwarsa untuk ' + found.nama + ' sebelum menjualnya.');
      return false;
    }
    if (found) {
      const qty = cart.find((i) => i.produk_id === found.id)?.jumlah || 0;
      if (qty >= found.total_stok) {
        setErrorMsg('Stok ' + found.nama + ' tidak mencukupi.');
        return false;
      }
      addToCart(found);
      setScanToast(`Scan OK: #${found.id} ${found.nama} (+1)`);
      setTimeout(() => setScanToast(''), 2500);
      return true;
    }
    setErrorMsg(`Barcode / ID "${rawCode}" tidak ditemukan.`);
    return false;
  };

  const handleScanSubmit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (
      !products.some((p) => String(p.id) === search.trim() || p.kode_barcode === search.trim()) &&
      filtered.length === 1 &&
      filtered[0].nama.toLowerCase().includes(search.toLowerCase()) &&
      search.trim()
    ) {
      addToCart(filtered[0]);
      setSearch('');
    } else if (handleScanCode(search)) {
      setSearch('');
    }
  };

  const updateQty = (produkId: number, delta: number) => {
    setErrorMsg('');
    setCart((prev) =>
      prev
        .map((i) => {
          if (i.produk_id !== produkId) return i;
          const next = i.jumlah + delta;
          if (next <= 0) return null;
          if (next > i.max_stok) return i;
          return { ...i, jumlah: next };
        })
        .filter((item) => item !== null),
    );
  };

  const subtotal = cart.reduce((sum, i) => sum + i.harga_jual * i.jumlah, 0);
  const bayarTunai = Number(uangDiterima || 0);
  const { totalBayar, kembalian } = calculatePayment({
    subtotal,
    diskon: Number(diskon || 0),
    bayarTunai,
  });

  const updateCash = (amount: string) => {
    setUangDiterima(amount);
    setErrorMsg('');
  };

  const handleCheckout = async () => {
    if (cart.length === 0 || loading) return;
    const blocked = cart.find((item) => {
      const p = products.find((p) => p.id === item.produk_id);
      return !p || hasExpiredStock(p) || item.jumlah > p.total_stok;
    });
    if (blocked) {
      setErrorMsg('Periksa stok dan tanggal kedaluwarsa ' + blocked.nama + ' sebelum melanjutkan.');
      return;
    }
    if (Number(diskon) < 0 || Number(diskon) > subtotal) {
      setErrorMsg('Periksa kembali jumlah diskon.');
      return;
    }
    if (uangDiterima !== '' && bayarTunai < totalBayar) {
      setErrorMsg('Uang yang diterima belum cukup.');
      return;
    }
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await apiFetch<CheckoutResponse>('/pos/checkout', {
        method: 'POST',
        body: JSON.stringify({
          items: cart.map((i) => ({ produk_id: i.produk_id, jumlah: i.jumlah })),
          diskon: Number(diskon || 0),
          metode_bayar: 'tunai',
          uang_diterima: bayarTunai > 0 ? bayarTunai : totalBayar,
          no_wa_pelanggan: noWa.trim() || null,
        }),
      });
      setLastReceipt(res);
      setPayment(false);
      printReceipt(res.data, user.nama);
      setCart([]);
      setDiskon('0');
      setUangDiterima('');
      setNoWa('');
      onCheckoutSuccess?.();
    } catch (err) {
      setErrorMsg(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const count = cart.reduce((n, i) => n + i.jumlah, 0);
  return (
    <div className="pos">
      <div className="stack" inert={loading}>
        <form className="search" onSubmit={handleScanSubmit}>
          <Search size={22} />
          <input
            ref={scanInputRef}
            autoFocus
            aria-label="Cari produk"
            placeholder="Cari produk, ID, atau barcode"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button type="submit" title="Tambah hasil pindai" aria-label="Tambah hasil pindai">
              <Plus />
            </button>
          )}
          <button
            type="button"
            aria-label="Pindai dengan kamera"
            title="Pindai dengan kamera"
            onClick={() => setCameraOpen(true)}
          >
            <ScanBarcode />
          </button>
        </form>
        {scanToast && (
          <p role="status" className="tag">
            {scanToast}
          </p>
        )}
        {errorMsg && !payment && (
          <div role="alert" className="error">
            {errorMsg}
          </div>
        )}
        <div className="tabs">
          {[...CATEGORIES, { id: 'lainnya', label: 'Lainnya' }]
            .filter((c) => c.id === 'semua' || products.some((p) => p.kategori === c.id))
            .map((c) => (
              <button
                key={c.id}
                aria-pressed={kategori === c.id}
                onClick={() => setKategori(c.id)}
                className={kategori === c.id ? 'active' : ''}
              >
                {c.label}
              </button>
            ))}
        </div>
        {filtered.length === 0 && (
          <div className="card stack">
            <p>Produk tidak ditemukan.</p>
            <button
              onClick={() => {
                setSearch('');
                setKategori('semua');
              }}
            >
              Tampilkan semua produk
            </button>
          </div>
        )}
        <div className="catalog">
          {filtered.map((p) => {
            const blocked = hasExpiredStock(p);
            const qty = cart.find((i) => i.produk_id === p.id)?.jumlah || 0;
            return (
              <ProductCard
                key={p.id}
                disabled={blocked || p.total_stok <= qty}
                onClick={() => addToCart(p)}
                title={
                  'ID #' +
                  p.id +
                  ' · ' +
                  p.kode_barcode +
                  (p.nearest_ed ? ' · Kedaluwarsa ' + p.nearest_ed : '')
                }
                image={
                  p.gambar_url ? (
                    <img className="pic" alt="" src={p.gambar_url} />
                  ) : (
                    <span className="pic flex items-center justify-center">
                      <ShoppingCart />
                    </span>
                  )
                }
                name={p.nama}
                low={blocked || p.stok_menipis}
                stock={
                  blocked
                    ? 'Terkunci · Cek batch kedaluwarsa'
                    : p.total_stok > 0
                      ? p.total_stok + ' ' + p.satuan
                      : 'Stok habis'
                }
                price={formatRp(p.harga_jual)}
                quantity={qty ? qty + '×' : null}
              />
            );
          })}
        </div>
      </div>
      {count > 0 && !payment && (
        <button
          className="primary float-cart"
          onClick={() => basketRef.current?.scrollIntoView({ block: 'start' })}
        >
          <ShoppingCart />
          Keranjang ({count}) · {formatRp(totalBayar)}
        </button>
      )}
      <div ref={basketRef} className="basket">
        <div className="card space-y-4" inert={loading} aria-busy={loading}>
          <div className="flex items-center justify-between border-b border-border-soft pb-3">
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-5 h-5 text-sage-dark" />
              <h2 className="font-bold text-base">Keranjang ({count})</h2>
            </div>
            {cart.length > 0 && (
              <button
                onClick={() => {
                  setCart([]);
                  setPayment(false);
                  setDiskon('0');
                  setUangDiterima('');
                  setNoWa('');
                  setErrorMsg('');
                }}
                className="text-xs text-ink-muted hover:text-red-700 flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Kosongkan
              </button>
            )}
          </div>

          {errorMsg && payment && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {cart.length === 0 ? (
            <div className="py-10 text-center text-sm text-ink-muted">
              Pilih produk untuk memulai transaksi.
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
                      aria-label={'Kurangi ' + item.nama}
                      onClick={() => {
                        updateQty(item.produk_id, -1);
                        if (count === 1) {
                          setDiskon('0');
                          setUangDiterima('');
                          setNoWa('');
                          setPayment(false);
                          setErrorMsg('');
                        }
                      }}
                      className="w-9 h-9 p-0 rounded-lg bg-ivory border border-border-soft flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="text-xs font-bold w-5 text-center">{item.jumlah}</span>
                    <button
                      aria-label={'Tambah ' + item.nama}
                      disabled={item.jumlah >= item.max_stok}
                      onClick={() => updateQty(item.produk_id, 1)}
                      className="w-9 h-9 p-0 rounded-lg bg-ivory border border-border-soft flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {!payment || !count ? (
            <div className="stack">
              <div className="row spread">
                <b>Total</b>
                <strong>{formatRp(totalBayar)}</strong>
              </div>
              <button className="primary" disabled={!count} onClick={() => setPayment(true)}>
                Bayar {formatRp(totalBayar)}
              </button>
            </div>
          ) : (
            <>
              <button className="link" onClick={() => setPayment(false)}>
                Kembali ke keranjang
              </button>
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
                    aria-label="Diskon dalam rupiah"
                    value={diskon}
                    onChange={(e) => {
                      setDiskon(e.target.value);
                      setErrorMsg('');
                    }}
                    className="w-28 px-2.5 py-1 rounded-lg bg-cream border border-border-soft text-right text-xs"
                  />
                </div>

                <div className="flex justify-between font-bold text-base pt-1">
                  <span>Total Bayar</span>
                  <span>{formatRp(totalBayar)}</span>
                </div>

                <div className="row font-semibold text-sage-dark">
                  <Banknote size={20} /> Pembayaran tunai
                </div>
                <div className="space-y-1.5">
                  <input
                    type="number"
                    aria-label="Uang diterima"
                    placeholder="Uang diterima (opsional)"
                    value={uangDiterima}
                    onChange={(e) => updateCash(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-cream border border-border-soft text-xs"
                  />
                  {totalBayar > 0 && (
                    <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => updateCash(String(totalBayar))}
                        className="py-1 rounded-lg bg-cream hover:bg-mint border border-border-soft font-semibold cursor-pointer"
                      >
                        Uang Pas
                      </button>
                      <button
                        type="button"
                        onClick={() => updateCash('50000')}
                        className="py-1 rounded-lg bg-cream hover:bg-mint border border-border-soft font-semibold cursor-pointer"
                      >
                        Rp 50rb
                      </button>
                      <button
                        type="button"
                        onClick={() => updateCash('100000')}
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

                <input
                  type="text"
                  aria-label="WhatsApp pelanggan"
                  placeholder="WhatsApp untuk struk (opsional)"
                  value={noWa}
                  onChange={(e) => setNoWa(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-cream border border-border-soft text-xs"
                />

                <button
                  disabled={cart.length === 0 || loading}
                  onClick={handleCheckout}
                  className="w-full py-3 rounded-xl bg-sage hover:bg-sage-dark text-ink font-bold text-sm flex items-center justify-center gap-2 transition disabled:opacity-50 cursor-pointer"
                >
                  <Banknote className="w-4 h-4" />
                  {loading ? 'Memproses...' : 'Konfirmasi pembayaran'}
                </button>
              </div>
            </>
          )}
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
                aria-label="Tutup kamera"
                onClick={() => setCameraOpen(false)}
                className="w-8 h-8 rounded-xl bg-cream flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <BarcodeScanner
              onScan={(code) => {
                if (handleScanCode(code)) setCameraOpen(false);
              }}
              unsupportedMessage="Browser ini belum mendukung pemindaian. Masukkan barcode secara manual."
            />
            <p className="text-xs text-ink-muted text-center">
              Arahkan kamera ke QR / barcode batang pada produk untuk otomatis masuk ke keranjang.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
