import { formatRp as rp } from '../api/client';
import type { Nota } from '../api/types';

export function printReceipt(trx: Nota, kasirName = 'Kasir') {
  if (!trx) return;

  const waktu = trx.waktu_transaksi
    ? new Date(trx.waktu_transaksi).toLocaleString('id-ID', {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : new Date().toLocaleString('id-ID');

  const itemsHtml = (trx.items || [])
    .map(
      (i) => `
      <tr>
        <td style="padding:4px 0;">
          <div style="font-weight:600;">${i.produk?.nama || 'Produk'}</div>
          <div style="font-size:11px;color:#555;">${i.jumlah} x ${rp(i.harga_satuan)}</div>
        </td>
        <td style="text-align:right;vertical-align:top;padding:4px 0;font-weight:600;">
          ${rp(i.subtotal)}
        </td>
      </tr>`
    )
    .join('');

  const isTunai = trx.metode_bayar === 'tunai';
  const paymentDetailHtml = isTunai
    ? `
      <div class="row"><span>Metode Bayar</span><strong>TUNAI</strong></div>
      <div class="row"><span>Uang Diterima</span><span>${rp(trx.uang_diterima)}</span></div>
      <div class="row"><span>Kembalian</span><strong>${rp(trx.kembalian)}</strong></div>
    `
    : `
      <div class="row"><span>Metode Bayar</span><strong>QRIS MIDTRANS</strong></div>
      <div class="row"><span>Biaya QRIS (0,7%)</span><span>${rp(trx.biaya_admin)}</span></div>
      <div class="row"><span>Status</span><strong>${String(trx.status_pembayaran || 'PAID').toUpperCase()}</strong></div>
    `;

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Nota ${trx.kode_transaksi}</title>
  <style>
    body { font-family: 'Courier New', monospace; width: 300px; margin: 0 auto; padding: 14px; color: #111; font-size: 12px; }
    .center { text-align: center; }
    .title { font-size: 16px; font-weight: 800; letter-spacing: 1px; }
    .sub { font-size: 11px; color: #444; margin-top: 2px; }
    .divider { border-top: 1px dashed #666; margin: 10px 0; }
    .row { display: flex; justify-content: space-between; margin: 3px 0; }
    table { width: 100%; border-collapse: collapse; }
    .total { font-size: 14px; font-weight: 800; }
    @media print { body { margin: 0; padding: 6px; } }
  </style>
</head>
<body>
  <div class="center">
    <div class="title">OTONOTA</div>
    <div class="sub">Minimarket Mandiri UMKM</div>
    <div class="sub">Jl. Rungkut Madya No. 77, Surabaya</div>
  </div>
  <div class="divider"></div>
  <div class="row"><span>No. Nota</span><span>${trx.kode_transaksi}</span></div>
  <div class="row"><span>Tanggal</span><span>${waktu}</span></div>
  <div class="row"><span>Kasir</span><span>${trx.pengguna?.nama || kasirName}</span></div>
  <div class="divider"></div>
  <table>${itemsHtml}</table>
  <div class="divider"></div>
  <div class="row"><span>Subtotal</span><span>${rp(trx.subtotal)}</span></div>
  ${Number(trx.diskon) > 0 ? `<div class="row"><span>Diskon</span><span>-${rp(trx.diskon)}</span></div>` : ''}
  ${Number(trx.biaya_admin) > 0 ? `<div class="row"><span>Biaya QRIS (0,7%)</span><span>${rp(trx.biaya_admin)}</span></div>` : ''}
  <div class="row total"><span>TOTAL BAYAR</span><span>${rp(trx.total_bayar)}</span></div>
  <div class="divider"></div>
  ${paymentDetailHtml}
  <div class="divider"></div>
  <div class="center sub">Terima kasih telah berbelanja di Otonota!</div>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`;

  const w = window.open('', '_blank', 'width=380,height=620');
  if (w) {
    w.document.open();
    w.document.write(html);
    w.document.close();
  }
}
