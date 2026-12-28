<?php

namespace Tests\Feature;

use Tests\TestCase;

class HealthAndProxyTest extends TestCase
{
    public function test_health_endpoint_returns_ok(): void
    {
        $this->get('/up')->assertOk();
    }

    public function test_trusted_proxy_headers_mark_request_as_https(): void
    {
        $response = $this->withHeaders([
            'X-Forwarded-Proto' => 'https',
            'X-Forwarded-Host' => 'otonota.example.com',
            'X-Forwarded-Port' => '443',
        ])->get('/up');

        $response->assertOk();
        $this->assertTrue(request()->isSecure());
    }
}
