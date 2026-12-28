<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Pengguna;
use App\Models\RekomendasiHarga;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class MarginController extends Controller
{
    public function index(): JsonResponse
    {
        $list = RekomendasiHarga::with(['produk', 'penyetuju:id,nama'])
            ->orderByRaw("CASE WHEN status = 'PENDING_APPROVAL' THEN 0 ELSE 1 END")
            ->orderByDesc('created_at')
            ->get();

        return response()->json(['data' => $list]);
    }

    public function approve(Request $request, RekomendasiHarga $rekomendasi): JsonResponse
    {
        if ($rekomendasi->status !== 'PENDING_APPROVAL') {
            return response()->json(['message' => 'Rekomendasi harga sudah diproses sebelumnya.'], 422);
        }

        $data = $request->validate([
            'harga_jual_baru' => 'nullable|numeric|min:100',
        ]);

        $authUser = $request->attributes->get('auth_user') ?? Pengguna::first();
        $hargaBaru = (float) ($data['harga_jual_baru'] ?? $rekomendasi->harga_jual_disarankan);

        $rekomendasi->produk->update(['harga_jual' => $hargaBaru]);
        $rekomendasi->update([
            'harga_jual_disarankan' => $hargaBaru,
            'status' => 'APPROVED',
            'disetujui_oleh' => $authUser->id,
            'disetujui_pada' => now(),
        ]);

        return response()->json([
            'message' => 'Harga jual baru disetujui dan diterapkan ke POS.',
            'data' => $rekomendasi->fresh('produk'),
        ]);
    }

    public function reject(RekomendasiHarga $rekomendasi): JsonResponse
    {
        $rekomendasi->update(['status' => 'REJECTED']);

        return response()->json([
            'message' => 'Rekomendasi perubahan harga ditolak. Harga POS tetap dipertahankan.',
            'data' => $rekomendasi,
        ]);
    }
}
