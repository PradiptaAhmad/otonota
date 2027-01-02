import type { SubmitEvent } from 'react';
import type { MessageResponse, Pemasok, RekomendasiHarga, WaResult } from '../api/types';
import { useState } from 'react';
import { Check, FileSpreadsheet, Mail, MessageCircle, PlusCircle, ShieldAlert, X } from 'lucide-react';
import { createProductForm } from '../utils/productForm';
import { apiFetch, errorMessage, formatRp } from '../api/client';

interface Props {
  isOwner: boolean;
  settings: boolean;
  marginList: RekomendasiHarga[];
  waStatus: WaResult | null;
  suppliers: Pemasok[];
  onRefresh: () => void;
}

export default function MarginAndNotifView({ isOwner, settings, marginList, waStatus, suppliers = [], onRefresh }: Props) {
  const [waPhone, setWaPhone] = useState('');
  const [waMsg, setWaMsg] = useState('Halo dari Otonota! Uji koneksi OpenWA berhasil.');
  const [emailTo, setEmailTo] = useState('');
  const openWaUrl = import.meta.env.VITE_OPENWA_URL || 'http://100.87.128.1:2785';
  const [notifFeedback, setNotifFeedback] = useState('');
  const [supPhones, setSupPhones] = useState<Record<number, string>>({});
  const [spreadsheetId, setSpreadsheetId] = useState('');
  const [serviceAccountJson, setServiceAccountJson] = useState('');
  const [sheetsFeedback, setSheetsFeedback] = useState('');

  // Form tambah produk cepat
  const [newProd, setNewProd] = useState(createProductForm);
  const [prodFeedback, setProdFeedback] = useState('');

  const handleMarginDecision = async (id: number, action: 'approve' | 'reject') => {
    try {
      await apiFetch(`/margin/${id}/${action}`, { method: 'POST' });
      onRefresh();
    } catch (err) {
      alert(errorMessage(err));
    }
  };

  const handleTestWa = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setNotifFeedback('Mengirim WhatsApp...');
    try {
      const res = await apiFetch<WaResult>('/notifikasi/test-wa', {
        method: 'POST',
        body: JSON.stringify({ no_wa: waPhone, pesan: waMsg }),
      });
      setNotifFeedback(res.ok ? `WA terkirim ke ${res.to}!` : `WA gagal: ${res.error || 'cek sesi'}`);
    } catch (err) {
      setNotifFeedback(errorMessage(err));
    }
  };

  const handleTestEmail = async () => {
    setNotifFeedback('Mengirim Email SMTP...');
    try {
      const res = await apiFetch('/notifikasi/test-email', {
        method: 'POST',
        body: JSON.stringify({
          email: emailTo,
          subjek: 'Otonota — Uji Koneksi Gmail SMTP',
          pesan: 'Koneksi Gmail SMTP dari aplikasi Otonota (Laravel + FrankenPHP) berjalan normal.',
        }),
      });
      setNotifFeedback(res.message);
    } catch (err) {
      setNotifFeedback(errorMessage(err));
    }
  };

  const handleAddProduct = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setProdFeedback('');
    try {
      const res = await apiFetch('/produk', {
        method: 'POST',
        body: JSON.stringify({
          ...newProd,
          harga_jual: Number(newProd.harga_jual),
          hpp_rata_rata: Number(newProd.hpp_rata_rata),
          stok_awal: Number(newProd.stok_awal),
        }),
      });
      setProdFeedback(res.message);
      setNewProd(createProductForm());
      onRefresh();
    } catch (err) {
      setProdFeedback(errorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      {!settings ? (
        <>
          <div className="bg-ivory border border-border-soft rounded-2xl p-5 space-y-3">
            <h2 className="font-bold text-base flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-sage-dark" />
              Usulan perubahan harga
            </h2>
            {marginList.length === 0 ? (
              <p className="text-sm text-ink-muted py-4 text-center">
                Semua produk memiliki margin di atas batas minimum toko.
              </p>
            ) : (
              <div className="space-y-2.5">
                {marginList.map((m) => (
                  <div
                    key={m.id}
                    className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-cream/60 border border-border-soft text-xs"
                  >
                    <div>
                      <p className="font-bold text-sm text-ink">{m.produk?.nama}</p>
                      <p className="text-ink-muted">
                        HPP: {formatRp(m.hpp_lama)} &rarr; <strong>{formatRp(m.hpp_baru)}</strong> •
                        Margin saat ini:{' '}
                        <strong className="text-amber-700">{m.margin_saat_ini_persen}%</strong> (min{' '}
                        {m.margin_minimum_persen}%)
                      </p>
                      <p className="text-ink mt-0.5">
                        Harga Lama: {formatRp(m.harga_jual_lama)} &rarr; Saran Harga Baru:{' '}
                        <strong className="text-sage-dark">{formatRp(m.harga_jual_disarankan)}</strong>
                      </p>
                    </div>

                    {isOwner && m.status === 'PENDING_APPROVAL' ? (
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleMarginDecision(m.id, 'reject')}
                          className="px-3 py-1.5 rounded-lg border border-border-soft bg-ivory text-xs font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" /> Tolak
                        </button>
                        <button
                          onClick={() => handleMarginDecision(m.id, 'approve')}
                          className="px-3.5 py-1.5 rounded-lg bg-sage hover:bg-sage-dark text-ink text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" /> Setujui Harga Baru
                        </button>
                      </div>
                    ) : (
                      <span className="px-2.5 py-1 rounded-full bg-mint font-semibold">{m.status}</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Tambah Produk UMKM */}
          <form
            onSubmit={handleAddProduct}
            className="bg-ivory border border-border-soft rounded-2xl p-5 space-y-3"
          >
            <h3 className="font-bold text-base flex items-center gap-2">
              <PlusCircle className="w-5 h-5 text-sage-dark" />
              Tambah produk dan stok awal
            </h3>
            {prodFeedback && (
              <p className="text-xs font-semibold bg-mint px-3 py-2 rounded-lg">{prodFeedback}</p>
            )}
            <div className="fields">
              <label>
                Barcode
                <input
                  required
                  placeholder="Barcode (mis. 899100999)"
                  value={newProd.kode_barcode}
                  onChange={(e) => setNewProd({ ...newProd, kode_barcode: e.target.value })}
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
              <label className="wide-field">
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
                Kedaluwarsa
                <input
                  type="date"
                  value={newProd.tanggal_kadaluwarsa}
                  onChange={(e) => setNewProd({ ...newProd, tanggal_kadaluwarsa: e.target.value })}
                  className="px-3 py-2 rounded-xl bg-cream border border-border-soft"
                />
              </label>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-sage hover:bg-sage-dark text-ink font-bold text-xs cursor-pointer"
            >
              Simpan Produk &amp; Batch Awal
            </button>
          </form>
        </>
      ) : (
        <div className="duo">
          <div className="bg-ivory border border-border-soft rounded-2xl p-5 space-y-3">
            <h3 className="font-bold text-base flex items-center gap-2">
              <MessageCircle className="w-5 h-5 text-sage-dark" />
              WhatsApp &amp; email
            </h3>
            <div className="p-3 rounded-xl bg-cream/80 border border-border-soft text-xs space-y-1">
              <div className="flex items-center justify-between gap-2">
                <p>
                  <strong>OpenWA</strong>{' '}
                  <span className="ml-1 px-2 py-0.5 rounded-full bg-mint font-semibold">
                    {waStatus?.ok ? 'Terhubung' : 'Cek Koneksi'}
                  </span>
                </p>
                {/^https?:\/\//.test(openWaUrl) && (
                  <a
                    href={openWaUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="px-2.5 py-1 rounded-lg bg-sage/40 hover:bg-sage text-ink font-semibold"
                  >
                    Buka OpenWA &rarr;
                  </a>
                )}
              </div>
            </div>

            {suppliers.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-border-soft text-xs">
                <p className="font-bold text-ink">WhatsApp pemasok untuk stok menipis dan PO</p>
                {suppliers.map((s) => (
                  <div key={s.id} className="supplier flex items-center gap-2">
                    <span className="flex-1 truncate font-medium">{s.nama}</span>
                    <input
                      aria-label={'WhatsApp ' + s.nama}
                      value={supPhones[s.id] ?? s.no_wa ?? ''}
                      onChange={(e) => setSupPhones({ ...supPhones, [s.id]: e.target.value })}
                      className="w-36 px-2.5 py-1 rounded-lg bg-cream border border-border-soft font-mono"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const res = await apiFetch(`/pemasok/${s.id}`, {
                            method: 'PUT',
                            body: JSON.stringify({ no_wa: supPhones[s.id] ?? s.no_wa }),
                          });
                          setNotifFeedback(res.message);
                          onRefresh?.();
                        } catch (err) {
                          setNotifFeedback(errorMessage(err));
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg bg-sage hover:bg-sage-dark text-ink font-bold cursor-pointer"
                    >
                      Simpan
                    </button>
                  </div>
                ))}
              </div>
            )}

            {notifFeedback && (
              <p className="text-xs font-semibold bg-mint px-3 py-2 rounded-lg">{notifFeedback}</p>
            )}

            <form onSubmit={handleTestWa} className="space-y-2 text-xs">
              <label>
                Email tujuan uji
                <input
                  type="email"
                  value={emailTo}
                  onChange={(e) => setEmailTo(e.target.value)}
                  placeholder="nama@contoh.id"
                />
              </label>
              <div className="flex gap-2">
                <input
                  required
                  aria-label="WhatsApp tujuan"
                  value={waPhone}
                  onChange={(e) => setWaPhone(e.target.value)}
                  placeholder="No WA (628...)"
                  className="w-40 px-3 py-2 rounded-xl bg-cream border border-border-soft"
                />
                <input
                  aria-label="Pesan uji"
                  value={waMsg}
                  onChange={(e) => setWaMsg(e.target.value)}
                  placeholder="Pesan uji WA"
                  className="flex-1 px-3 py-2 rounded-xl bg-cream border border-border-soft"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 py-2 rounded-xl bg-sage hover:bg-sage-dark text-ink font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" /> Uji Kirim WA
                </button>
                <button
                  type="button"
                  disabled={!emailTo.includes('@')}
                  onClick={handleTestEmail}
                  className="flex-1 py-2 rounded-xl bg-cream border border-border-soft hover:bg-mint text-ink font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5" /> Uji email
                </button>
              </div>
            </form>
          </div>

          {/* Google Sheets Auto-Export & Sinkronisasi Barang Masuk */}
          <div className="bg-ivory border border-border-soft rounded-2xl p-5 space-y-3">
            <h3 className="font-bold text-base flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-sage-dark" />
              Sinkronisasi Google Sheets
            </h3>
            <p className="text-xs text-ink-muted">
              Otomatis mengekspor transaksi POS &amp; update stok dari foto struk supplier ke tab{' '}
              <code>Penjualan</code>, <code>Barang Masuk</code>, dan <code>Stok Produk</code> di Google
              Sheets.
            </p>
            {sheetsFeedback && (
              <p className="text-xs font-semibold bg-mint px-3 py-2 rounded-lg">{sheetsFeedback}</p>
            )}
            <div className="stack text-xs">
              <div className="space-y-2">
                <input
                  placeholder="Spreadsheet ID (dari URL docs.google.com/spreadsheets/d/<ID>/edit)"
                  aria-label="ID spreadsheet"
                  value={spreadsheetId}
                  onChange={(e) => setSpreadsheetId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-cream border border-border-soft font-mono"
                />
                <textarea
                  rows={4}
                  placeholder="Tempel isi file JSON Service Account Google di sini..."
                  aria-label="JSON akun layanan"
                  value={serviceAccountJson}
                  onChange={(e) => setServiceAccountJson(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-cream border border-border-soft font-mono"
                />
              </div>
              <div className="flex flex-col justify-between gap-2 bg-cream/60 p-3.5 rounded-xl border border-border-soft">
                <div className="space-y-1 text-ink-muted">
                  <p>
                    <strong>Cara Hubungkan (OAuth 2.0):</strong>
                  </p>
                  <p>
                    1. Masukkan <strong>Spreadsheet ID</strong> Anda di atas, lalu klik{' '}
                    <strong>Simpan ID</strong>.
                  </p>
                  <p>
                    2. Klik <strong>Hubungkan Google (OAuth)</strong> dan izinkan akses Google Sheets.
                  </p>
                  <p>
                    3. Klik <strong>Export &amp; Sync Sekarang</strong> untuk ekspor terstruktur.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const res = await apiFetch('/sheets/config', {
                          method: 'POST',
                          body: JSON.stringify({
                            spreadsheet_id: spreadsheetId,
                            service_account_json: serviceAccountJson || null,
                          }),
                        });
                        setSheetsFeedback(res.message);
                      } catch (err) {
                        setSheetsFeedback(errorMessage(err));
                      }
                    }}
                    className="px-3 py-2 rounded-xl bg-ivory border border-border-soft hover:bg-mint font-bold cursor-pointer"
                  >
                    Simpan ID
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const res = await apiFetch<{ url: string }>('/sheets/oauth/url');
                        if (res.url) window.open(res.url, '_blank', 'width=520,height=640');
                      } catch (err) {
                        setSheetsFeedback(errorMessage(err));
                      }
                    }}
                    className="px-3 py-2 rounded-xl bg-mint border border-sage/40 hover:bg-sage/50 text-ink font-bold cursor-pointer"
                  >
                    Hubungkan Google (OAuth)
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      setSheetsFeedback('Membuat Spreadsheet baru & mengekspor data...');
                      try {
                        const res = await apiFetch<MessageResponse & { spreadsheet_id?: string; spreadsheet_url?: string }>('/sheets/create', { method: 'POST' });
                        if (res.spreadsheet_id) setSpreadsheetId(res.spreadsheet_id);
                        setSheetsFeedback(
                          res.spreadsheet_url
                            ? `${res.message} URL: ${res.spreadsheet_url}`
                            : res.message,
                        );
                      } catch (err) {
                        setSheetsFeedback(errorMessage(err));
                      }
                    }}
                    className="px-3 py-2 rounded-xl bg-ivory border border-sage/50 hover:bg-mint text-ink font-bold cursor-pointer"
                  >
                    + Buat Spreadsheet Baru
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      setSheetsFeedback('Mengekspor ke Google Sheets...');
                      try {
                        const res = await apiFetch('/sheets/sync', { method: 'POST' });
                        setSheetsFeedback(res.message);
                      } catch (err) {
                        setSheetsFeedback(errorMessage(err));
                      }
                    }}
                    className="flex-1 py-2 rounded-xl bg-sage hover:bg-sage-dark text-ink font-bold cursor-pointer"
                  >
                    Export &amp; Sync
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
