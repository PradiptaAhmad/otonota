<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ItemPenerimaan;
use App\Models\ItemPenjualan;
use App\Models\Produk;
use App\Models\TransaksiPenjualan;
use App\Services\AiAgentService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

class MonthlyReportController extends Controller
{
    public function __construct(private readonly AiAgentService $agent) {}

    public function summary(Request $request): JsonResponse
    {
        $report = $this->buildReportData($request);

        return response()->json($report);
    }

    public function exportExcel(Request $request): Response
    {
        $report = $this->buildReportData($request);
        $r = $report['ringkasan'];
        $ai = $report['analisis_ai'];
        $filename = sprintf('laporan-otonota-%04d-%02d.xls', $r['tahun'], $r['bulan']);

        $xml = $this->buildSpreadsheetMl($report, $r, $ai);

        return response($xml, 200, [
            'Content-Type' => 'application/vnd.ms-excel; charset=UTF-8',
            'Content-Disposition' => "attachment; filename=\"{$filename}\"",
        ]);
    }

    private function buildReportData(Request $request): array
    {
        $bulan = max(1, min(12, (int) $request->input('bulan', now()->month)));
        $tahun = max(2020, min(2100, (int) $request->input('tahun', now()->year)));

        $start = Carbon::create($tahun, $bulan, 1)->startOfMonth();
        $end = $start->copy()->endOfMonth();
        $daysInMonth = $start->daysInMonth;

        // 1. Barang Masuk (berdasarkan penerimaan_barang.waktu_terima di bulan & tahun tsb)
        $barangMasuk = ItemPenerimaan::query()
            ->join('penerimaan_barang', 'penerimaan_barang.id', '=', 'item_penerimaan.penerimaan_barang_id')
            ->join('produk', 'produk.id', '=', 'item_penerimaan.produk_id')
            ->whereBetween('penerimaan_barang.waktu_terima', [$start, $end])
            ->orderByDesc('penerimaan_barang.waktu_terima')
            ->select([
                'penerimaan_barang.kode_penerimaan',
                'penerimaan_barang.waktu_terima',
                'produk.nama as produk_nama',
                'produk.satuan',
                'item_penerimaan.jumlah_fisik_nota as qty_masuk',
                'item_penerimaan.harga_nota',
                'item_penerimaan.tanggal_kadaluwarsa',
            ])
            ->get()
            ->map(fn ($row) => [
                'kode_penerimaan' => $row->kode_penerimaan,
                'waktu_terima' => Carbon::parse($row->waktu_terima)->toDateTimeString(),
                'nama' => $row->produk_nama,
                'satuan' => $row->satuan,
                'qty_masuk' => (int) $row->qty_masuk,
                'harga_nota' => (float) $row->harga_nota,
                'total_nilai_masuk' => (float) $row->qty_masuk * (float) $row->harga_nota,
                'tanggal_kadaluwarsa' => $row->tanggal_kadaluwarsa,
            ])
            ->values()
            ->all();

        // 2. Barang Terjual & Laba Penjualan
        $barangTerjual = ItemPenjualan::query()
            ->join('transaksi_penjualan', 'transaksi_penjualan.id', '=', 'item_penjualan.transaksi_penjualan_id')
            ->join('produk', 'produk.id', '=', 'item_penjualan.produk_id')
            ->whereBetween('transaksi_penjualan.waktu_transaksi', [$start, $end])
            ->groupBy('produk.id', 'produk.nama', 'produk.satuan')
            ->selectRaw('produk.id as produk_id, produk.nama, produk.satuan, SUM(item_penjualan.jumlah) as qty_terjual, SUM(item_penjualan.subtotal) as total_omzet, SUM(item_penjualan.hpp_satuan * item_penjualan.jumlah) as total_hpp')
            ->orderByDesc('qty_terjual')
            ->get()
            ->map(function ($row) {
                $omzet = (float) $row->total_omzet;
                $hpp = (float) $row->total_hpp;

                return [
                    'produk_id' => (int) $row->produk_id,
                    'nama' => $row->nama,
                    'satuan' => $row->satuan,
                    'qty_terjual' => (int) $row->qty_terjual,
                    'total_omzet' => $omzet,
                    'total_hpp' => $hpp,
                    'total_laba' => $omzet - $hpp,
                ];
            })
            ->values()
            ->all();

        // 3. Produk Tersedia (Stok Saat Ini)
        $produkTersedia = Produk::query()
            ->leftJoin('batch_stok', 'batch_stok.produk_id', '=', 'produk.id')
            ->where('produk.aktif', true)
            ->groupBy('produk.id', 'produk.kode_barcode', 'produk.nama', 'produk.satuan', 'produk.stok_minimum', 'produk.harga_jual', 'produk.hpp_rata_rata')
            ->selectRaw('produk.id, produk.kode_barcode, produk.nama, produk.satuan, produk.stok_minimum, produk.harga_jual, produk.hpp_rata_rata, COALESCE(SUM(batch_stok.jumlah_sisa), 0) as stok_tersedia')
            ->orderBy('produk.nama')
            ->get()
            ->map(fn ($row) => [
                'kode_barcode' => $row->kode_barcode,
                'nama' => $row->nama,
                'satuan' => $row->satuan,
                'stok_tersedia' => (int) $row->stok_tersedia,
                'stok_minimum' => (int) $row->stok_minimum,
                'harga_jual' => (float) $row->harga_jual,
                'hpp_rata_rata' => (float) $row->hpp_rata_rata,
            ])
            ->values()
            ->all();

        $jumlahTransaksi = TransaksiPenjualan::whereBetween('waktu_transaksi', [$start, $end])->count();
        $totalOmzet = (float) collect($barangTerjual)->sum('total_omzet');
        $totalHpp = (float) collect($barangTerjual)->sum('total_hpp');
        $totalLaba = $totalOmzet - $totalHpp;

        $facts = [
            'ringkasan' => [
                'periode' => $start->translatedFormat('F Y'),
                'bulan' => $bulan,
                'tahun' => $tahun,
                'total_qty_masuk' => (int) collect($barangMasuk)->sum('qty_masuk'),
                'total_qty_terjual' => (int) collect($barangTerjual)->sum('qty_terjual'),
                'jumlah_produk_tersedia' => count($produkTersedia),
                'total_unit_stok_tersedia' => (int) collect($produkTersedia)->sum('stok_tersedia'),
                'jumlah_transaksi' => $jumlahTransaksi,
                'total_omzet' => $totalOmzet,
                'total_hpp' => $totalHpp,
                'total_laba' => $totalLaba,
                'rata_rata_laba_per_transaksi' => $jumlahTransaksi > 0 ? round($totalLaba / $jumlahTransaksi, 2) : 0,
                'rata_rata_laba_harian' => round($totalLaba / $daysInMonth, 2),
            ],
            'barang_masuk' => $barangMasuk,
            'barang_terjual' => $barangTerjual,
            'produk_tersedia' => $produkTersedia,
        ];

        $facts['analisis_ai'] = $this->agent->analyzeMonthlyReport($facts);

        return $facts;
    }

    private function buildSpreadsheetMl(array $report, array $r, array $ai): string
    {
        $esc = fn (mixed $v): string => htmlspecialchars((string) $v, ENT_XML1 | ENT_QUOTES, 'UTF-8');
        $rowXml = function (array $cells, string $style = '', array $cellStyles = []): string {
            $out = '<Row>';
            foreach ($cells as $idx => $cell) {
                $cellStyle = $cellStyles[$idx] ?? $style;
                $attr = $cellStyle ? " ss:StyleID=\"{$cellStyle}\"" : '';
                $type = is_int($cell) || is_float($cell) ? 'Number' : 'String';
                $out .= "<Cell{$attr}><Data ss:Type=\"{$type}\">" . htmlspecialchars((string) $cell, ENT_XML1 | ENT_QUOTES, 'UTF-8') . '</Data></Cell>';
            }

            return $out . '</Row>';
        };

        $sheet1Parts = [
            $rowXml(['Laporan Bulanan Otonota', $r['periode'], '', '', '', ''], 'Header'),
            $rowXml(['', '']),
            $rowXml(['1. Rincian Barang Masuk', 'Kode Nota', 'Qty Masuk', 'Satuan', 'Harga Nota (Rp)', 'Total Nilai (Rp)'], 'Header'),
        ];

        if (empty($report['barang_masuk'])) {
            $sheet1Parts[] = $rowXml(['Tidak ada barang masuk pada periode ini', '-', 0, '-', 0, 0], '', [4 => 'CurrencyRp', 5 => 'CurrencyRp']);
        } else {
            foreach ($report['barang_masuk'] as $m) {
                $sheet1Parts[] = $rowXml(
                    [$m['nama'], $m['kode_penerimaan'], $m['qty_masuk'], $m['satuan'], $m['harga_nota'], $m['total_nilai_masuk']],
                    '',
                    [4 => 'CurrencyRp', 5 => 'CurrencyRp']
                );
            }
        }

        $sheet1Parts[] = $rowXml(['', '']);
        $sheet1Parts[] = $rowXml(['2. Rincian Barang Terjual', 'Qty Terjual', 'Satuan', 'Omzet (Rp)', 'Laba (Rp)'], 'Header');
        if (empty($report['barang_terjual'])) {
            $sheet1Parts[] = $rowXml(['Belum ada penjualan pada periode ini', 0, '-', 0, 0], '', [3 => 'CurrencyRp', 4 => 'CurrencyRp']);
        } else {
            foreach ($report['barang_terjual'] as $s) {
                $sheet1Parts[] = $rowXml(
                    [$s['nama'], $s['qty_terjual'], $s['satuan'], $s['total_omzet'], $s['total_laba']],
                    '',
                    [3 => 'CurrencyRp', 4 => 'CurrencyRp']
                );
            }
        }

        $sheet1Parts[] = $rowXml(['', '']);
        $sheet1Parts[] = $rowXml(['3. Rincian Produk Tersedia', 'Stok Tersedia', 'Stok Minimum', 'Satuan', 'Harga Jual (Rp)'], 'Header');
        foreach ($report['produk_tersedia'] as $p) {
            $sheet1Parts[] = $rowXml(
                [$p['nama'], $p['stok_tersedia'], $p['stok_minimum'], $p['satuan'], $p['harga_jual']],
                '',
                [4 => 'CurrencyRp']
            );
        }

        $sheet1Parts[] = $rowXml(['', '']);
        $sheet1Parts[] = $rowXml(['4. Ringkasan Laporan Bulanan', $r['periode'], 'Satuan'], 'Header');
        $sheet1Parts[] = $rowXml(['Total Barang Masuk', $r['total_qty_masuk'], 'unit']);
        $sheet1Parts[] = $rowXml(['Total Barang Terjual', $r['total_qty_terjual'], 'unit']);
        $sheet1Parts[] = $rowXml(['Jumlah Produk Aktif Tersedia', $r['jumlah_produk_tersedia'], 'SKU']);
        $sheet1Parts[] = $rowXml(['Total Unit Stok Tersedia', $r['total_unit_stok_tersedia'], 'unit']);
        $sheet1Parts[] = $rowXml(['Jumlah Transaksi Penjualan', $r['jumlah_transaksi'], 'transaksi']);
        $sheet1Parts[] = $rowXml(['Total Omzet Penjualan', $r['total_omzet'], 'Rp'], '', [1 => 'CurrencyRp']);
        $sheet1Parts[] = $rowXml(['Total HPP', $r['total_hpp'], 'Rp'], '', [1 => 'CurrencyRp']);
        $sheet1Parts[] = $rowXml(['Total Laba Penjualan', $r['total_laba'], 'Rp'], '', [1 => 'CurrencyRp']);
        $sheet1Parts[] = $rowXml(['Rata-Rata Laba / Transaksi', $r['rata_rata_laba_per_transaksi'], 'Rp / transaksi'], '', [1 => 'CurrencyRp']);
        $sheet1Parts[] = $rowXml(['Rata-Rata Laba Harian', $r['rata_rata_laba_harian'], 'Rp / hari'], '', [1 => 'CurrencyRp']);

        $sheet1Parts[] = $rowXml(['', '']);
        $sheet1Parts[] = $rowXml(['5. Poin Analisis AI (Terikat Database)', ''], 'Header');
        $sheet1Parts[] = $rowXml(['• Ringkasan', $ai['ringkasan_eksekutif'] ?? '-'], 'Wrap');
        $sheet1Parts[] = $rowXml(['• Sorotan', $ai['sorotan_performa'] ?? '-'], 'Wrap');
        $sheet1Parts[] = $rowXml(['• Rekomendasi', $ai['rekomendasi_tindakan'] ?? '-'], 'Wrap');

        $sheet1Rows = implode('', $sheet1Parts);

        $sheet2Rows = $rowXml(['Kode Penerimaan', 'Waktu Terima', 'Produk', 'Qty Masuk', 'Satuan', 'Harga Nota (Rp)', 'Total Nilai (Rp)', 'Tanggal ED'], 'Header');
        foreach ($report['barang_masuk'] as $m) {
            $sheet2Rows .= $rowXml([
                $m['kode_penerimaan'],
                $m['waktu_terima'],
                $m['nama'],
                $m['qty_masuk'],
                $m['satuan'],
                $m['harga_nota'],
                $m['total_nilai_masuk'],
                $m['tanggal_kadaluwarsa'] ?? '-',
            ], '', [5 => 'CurrencyRp', 6 => 'CurrencyRp']);
        }

        $sheet3Rows = $rowXml(['Produk', 'Qty Terjual', 'Satuan', 'Total Omzet (Rp)', 'Total HPP (Rp)', 'Total Laba (Rp)'], 'Header');
        foreach ($report['barang_terjual'] as $s) {
            $sheet3Rows .= $rowXml([
                $s['nama'],
                $s['qty_terjual'],
                $s['satuan'],
                $s['total_omzet'],
                $s['total_hpp'],
                $s['total_laba'],
            ], '', [3 => 'CurrencyRp', 4 => 'CurrencyRp', 5 => 'CurrencyRp']);
        }

        $sheet4Rows = $rowXml(['Barcode', 'Produk', 'Stok Tersedia', 'Stok Minimum', 'Satuan', 'Harga Jual (Rp)', 'HPP Rata-Rata (Rp)'], 'Header');
        foreach ($report['produk_tersedia'] as $p) {
            $sheet4Rows .= $rowXml([
                $p['kode_barcode'],
                $p['nama'],
                $p['stok_tersedia'],
                $p['stok_minimum'],
                $p['satuan'],
                $p['harga_jual'],
                $p['hpp_rata_rata'],
            ], '', [5 => 'CurrencyRp', 6 => 'CurrencyRp']);
        }

        return <<<XML
<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Header">
   <Font ss:Bold="1"/>
   <Interior ss:Color="#E5EFE7" ss:Pattern="Solid"/>
  </Style>
  <Style ss:ID="Wrap">
   <Alignment ss:WrapText="1" ss:Vertical="Top"/>
  </Style>
  <Style ss:ID="CurrencyRp">
   <NumberFormat ss:Format="&quot;Rp &quot;#,##0"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="{$esc('Ringkasan & Analisis AI')}">
  <Table>
   <Column ss:Width="210"/>
   <Column ss:Width="260"/>
   <Column ss:Width="100"/>
   <Column ss:Width="90"/>
   <Column ss:Width="130"/>
   <Column ss:Width="130"/>
   {$sheet1Rows}
  </Table>
 </Worksheet>
 <Worksheet ss:Name="{$esc('Barang Masuk')}"><Table>{$sheet2Rows}</Table></Worksheet>
 <Worksheet ss:Name="{$esc('Barang Terjual')}"><Table>{$sheet3Rows}</Table></Worksheet>
 <Worksheet ss:Name="{$esc('Produk Tersedia')}"><Table>{$sheet4Rows}</Table></Worksheet>
</Workbook>
XML;
    }
}
