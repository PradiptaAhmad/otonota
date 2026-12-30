<?php

namespace Tests\Feature;

use App\Services\ReceiptStorageService;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class R2ReceiptStorageTest extends TestCase
{
    public function test_receipt_storage_service_stores_to_r2_preserving_format_and_size_limit(): void
    {
        Storage::fake('r2');

        $service = new ReceiptStorageService;
        // 120 KB fake JPEG image (under 500 KB limit)
        $file = UploadedFile::fake()->create('nota-supplier.jpg', 120, 'image/jpeg');

        $result = $service->storeCompressedReceipt($file, 'nota');

        $this->assertSame('r2', $result['disk']);
        $this->assertSame('image/jpeg', $result['mime_type']);
        $this->assertStringEndsWith('.jpg', $result['path']);
        $this->assertLessThanOrEqual(500 * 1024, $result['stored_bytes']);
        Storage::disk('r2')->assertExists($result['path']);
    }
}
