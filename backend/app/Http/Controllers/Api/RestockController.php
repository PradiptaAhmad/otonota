<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Pengguna;
use App\Models\PesananPembelian;
use App\Models\RencanaRestock;
use App\Services\AiAgentService;
use App\Services\WhatsAppService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class RestockController extends Controller
{
    public function __construct(
        private readonly AiAgentService $agent,
        private readonly WhatsAppService $wa,
    ) {}

    public function index(): JsonResponse
    {
        $rencana = RencanaRestock::with([
            'pengguna:id,nama',
            'pesananPembelian.pemasok',
            'pesananPembelian.items.produk',
        ])->orderByDesc('created_at')->limit(20)->get();

        $poList = PesananPembelian::with(['pemasok', 'items.produk', 'rencanaRestock:id,kode_rencana'])
            ->orderByDesc('created_at')
            ->limit(30)
            ->get();

        return response()->json([
            'rencana_restock' => $rencana,
            'pesanan_pembelian' => $poList,
        ]);
    }

    /**
     * Jalankan Agen AI (ReAct Tool Calling) untuk menyusun draf Split-PO.
     */
    public function runAgent(Request $request): JsonResponse
    {
        $data = $request->validate([
            'anggaran_maksimal' => 'required|numeric|min:50000',
            'instruksi_tambahan' => 'nullable|string|max:500',
        ]);

        $authUser = $request->attributes->get('auth_user') ?? Pengguna::first();

        $rencana = $this->agent->runRestockAgent(
            $authUser->id,
            (float) $data['anggaran_maksimal'],
            $data['instruksi_tambahan'] ?? null
        );

        return response()->json([
            'message' => 'Agen AI selesai menyusun draf Split-PO. Menunggu persetujuan pemilik.',
            'data' => $rencana,
        ], 201);
    }

    /**
     * Human-in-the-Loop Gate: Pemilik menyetujui PO lalu dikirim ke pemasok via WhatsApp.
     */
    public function approvePo(Request $request, PesananPembelian $po): JsonResponse
    {
        if ($po->status !== 'PENDING_APPROVAL') {
            return response()->json(['message' => 'PO ini tidak dalam status menunggu persetujuan.'], 422);
        }

        $po->load('pemasok', 'items.produk');
        $po->status = 'SENT_TO_SUPPLIER';
        $po->disetujui_pada = now();

        $itemsText = $po->items->map(
            fn ($i) => "- {$i->produk->nama}: {$i->jumlah_dipesan} {$i->produk->satuan} @ Rp " . number_format($i->harga_satuan_po, 0, ',', '.')
        )->implode("\n");

        $pesanWa = "*PURCHASE ORDER OTONOTA*\n"
            . "No PO: *{$po->kode_po}*\n"
            . "Kepada: {$po->pemasok->nama}\n\n"
            . "Rincian Barang:\n{$itemsText}\n\n"
            . "Ongkos Kirim: Rp " . number_format($po->ongkos_kirim, 0, ',', '.') . "\n"
            . "Total Biaya: *Rp " . number_format($po->total_biaya, 0, ',', '.') . "*\n\n"
            . "Mohon konfirmasi pengiriman. Terima kasih.";

        $waResult = $this->wa->sendText($po->pemasok->no_wa, $pesanWa);
        if (!empty($waResult['ok'])) {
            $po->dikirim_wa_pada = now();
        }
        $po->save();

        if ($po->rencanaRestock) {
            $pendingLeft = $po->rencanaRestock->pesananPembelian()->where('status', 'PENDING_APPROVAL')->count();
            if ($pendingLeft === 0) {
                $po->rencanaRestock->update(['status' => 'APPROVED']);
            }
        }

        return response()->json([
            'message' => 'PO disetujui pemilik dan dikirim ke pemasok.',
            'data' => $po->fresh(['pemasok', 'items.produk']),
            'wa_result' => $waResult,
        ]);
    }

    public function revisePo(Request $request, PesananPembelian $po): JsonResponse
    {
        $data = $request->validate([
            'catatan' => 'nullable|string|max:500',
        ]);

        $po->status = 'CANCELLED';
        $po->catatan = $data['catatan'] ?? 'Dibatalkan / direvisi oleh pemilik';
        $po->save();

        return response()->json([
            'message' => 'PO ditandai revisi/dibatalkan oleh pemilik.',
            'data' => $po,
        ]);
    }
}
