<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class MidtransService
{
    private string $serverKey;
    private string $baseUrl;

    public function __construct()
    {
        $this->serverKey = (string) config('services.midtrans.server_key', env('MIDTRANS_SERVER_KEY', ''));
        $isProd = (bool) config('services.midtrans.is_production', false);
        $this->baseUrl = $isProd
            ? 'https://api.midtrans.com/v2'
            : 'https://api.sandbox.midtrans.com/v2';
    }

    /**
     * Direct QRIS Charge via Midtrans Core API (/v2/charge).
     */
    public function chargeQris(string $orderId, int $grossAmount, array $itemDetails = []): array
    {
        if (empty($this->serverKey)) {
            return ['ok' => false, 'message' => 'MIDTRANS_SERVER_KEY belum dikonfigurasi.'];
        }

        $payload = [
            'payment_type' => 'qris',
            'transaction_details' => [
                'order_id' => $orderId,
                'gross_amount' => $grossAmount,
            ],
            'qris' => [
                'acquirer' => 'gopay',
            ],
        ];

        if (!empty($itemDetails)) {
            $payload['item_details'] = $itemDetails;
        }

        try {
            $res = Http::timeout(15)
                ->withBasicAuth($this->serverKey, '')
                ->withHeaders([
                    'Accept' => 'application/json',
                    'Content-Type' => 'application/json',
                ])
                ->post("{$this->baseUrl}/charge", $payload);

            $body = $res->json() ?? [];
            $qrUrl = null;
            if (!empty($body['actions']) && is_array($body['actions'])) {
                foreach ($body['actions'] as $act) {
                    if (($act['name'] ?? '') === 'generate-qr-code') {
                        $qrUrl = $act['url'] ?? null;
                        break;
                    }
                }
            }

            return [
                'ok' => $res->successful() && in_array($body['status_code'] ?? '', ['200', '201']),
                'status_code' => $body['status_code'] ?? $res->status(),
                'transaction_id' => $body['transaction_id'] ?? null,
                'transaction_status' => $body['transaction_status'] ?? 'pending',
                'qr_url' => $qrUrl,
                'qr_string' => $body['qr_string'] ?? null,
                'expiry_time' => $body['expiry_time'] ?? null,
                'raw' => $body,
            ];
        } catch (\Throwable $e) {
            Log::error('Midtrans QRIS charge failed: ' . $e->getMessage());
            return ['ok' => false, 'message' => $e->getMessage()];
        }
    }

    public function checkStatus(string $orderId): array
    {
        if (empty($this->serverKey)) {
            return ['ok' => false, 'message' => 'MIDTRANS_SERVER_KEY belum dikonfigurasi.'];
        }

        try {
            $res = Http::timeout(10)
                ->withBasicAuth($this->serverKey, '')
                ->withHeaders(['Accept' => 'application/json'])
                ->get("{$this->baseUrl}/{$orderId}/status");

            $body = $res->json() ?? [];
            return [
                'ok' => $res->successful(),
                'transaction_status' => $body['transaction_status'] ?? 'unknown',
                'fraud_status' => $body['fraud_status'] ?? null,
                'raw' => $body,
            ];
        } catch (\Throwable $e) {
            return ['ok' => false, 'message' => $e->getMessage()];
        }
    }
}
