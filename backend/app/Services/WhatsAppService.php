<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class WhatsAppService
{
    private string $baseUrl;
    private string $apiKey;
    private string $sessionId;

    public function __construct()
    {
        $this->baseUrl = rtrim((string) config('services.openwa.base_url', env('OPENWA_BASE_URL', 'http://100.87.128.1:2785')), '/');
        $this->apiKey = (string) config('services.openwa.api_key', env('OPENWA_API_KEY', ''));
        $this->sessionId = (string) config('services.openwa.session_id', env('OPENWA_SESSION_ID', '4451c8f2-a4a8-466f-92ab-1465832c039a'));
    }

    public function getSessions(bool $forceRefresh = false): array
    {
        if (empty($this->apiKey)) {
            return ['ok' => false, 'error' => 'OPENWA_API_KEY belum dikonfigurasi'];
        }

        $fetcher = function (): array {
            try {
                $res = Http::connectTimeout(1.5)
                    ->timeout(2)
                    ->withToken($this->apiKey)
                    ->get("{$this->baseUrl}/api/sessions");

                return [
                    'ok' => $res->successful(),
                    'status' => $res->status(),
                    'sessions' => $res->json(),
                ];
            } catch (\Throwable $e) {
                return ['ok' => false, 'error' => $e->getMessage()];
            }
        };

        if ($forceRefresh) {
            $result = $fetcher();
            Cache::put('openwa:sessions_status', $result, 60);

            return $result;
        }

        return Cache::remember('openwa:sessions_status', 60, $fetcher);
    }

    public function sendText(string $phone, string $message): array
    {
        if (empty($this->apiKey)) {
            return ['ok' => false, 'skipped' => true, 'error' => 'OPENWA_API_KEY kosong'];
        }

        $normalized = preg_replace('/[^0-9]/', '', $phone) ?? $phone;
        if (str_starts_with($normalized, '0')) {
            $normalized = '62' . substr($normalized, 1);
        }

        try {
            $sessionId = $this->resolveActiveSessionId();

            $res = Http::timeout(10)
                ->withToken($this->apiKey)
                ->post("{$this->baseUrl}/api/sessions/{$sessionId}/messages/send-text", [
                    'to' => $normalized,
                    'text' => $message,
                ]);

            return [
                'ok' => $res->successful(),
                'status' => $res->status(),
                'session_id' => $sessionId,
                'to' => $normalized,
                'response' => $res->json(),
            ];
        } catch (\Throwable $e) {
            Log::warning('OpenWA sendText failed: ' . $e->getMessage());
            return ['ok' => false, 'error' => $e->getMessage()];
        }
    }

    private function resolveActiveSessionId(): string
    {
        if (!empty($this->sessionId)) {
            return $this->sessionId;
        }

        $sessions = $this->getSessions();
        if (!empty($sessions['sessions']) && is_array($sessions['sessions'])) {
            foreach ($sessions['sessions'] as $s) {
                if (($s['status'] ?? '') === 'ready' && !empty($s['id'])) {
                    return $s['id'];
                }
            }
            if (!empty($sessions['sessions'][0]['id'])) {
                return $sessions['sessions'][0]['id'];
            }
        }

        return $this->sessionId;
    }
}
