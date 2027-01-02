<?php

namespace App\Services;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class ReceiptStorageService
{
    public const DEFAULT_MAX_KB = 500;
    public const MAX_DIMENSION = 1600;

    /**
     * Kompres foto nota dengan format tetap sama (jpg/png/webp), batasi ukuran maksimal (default 500 KB),
     * lalu simpan ke disk Cloudflare R2.
     *
     * @return array{path: string, disk: string, mime_type: string, original_bytes: int, stored_bytes: int}
     */
    public function storeCompressedReceipt(UploadedFile $file, string $directory = 'nota'): array
    {
        $maxBytes = max(100, (int) env('R2_MAX_IMAGE_KB', self::DEFAULT_MAX_KB)) * 1024;
        $rawBytes = file_get_contents($file->getRealPath());
        $originalBytes = strlen($rawBytes);
        $mime = strtolower($file->getMimeType() ?: 'image/jpeg');
        $ext = strtolower($file->getClientOriginalExtension() ?: match ($mime) {
            'image/png' => 'png',
            'image/webp' => 'webp',
            default => 'jpg',
        });

        $finalBytes = $this->compressSameFormat($rawBytes, $mime, $maxBytes);
        if (strlen($finalBytes) > $maxBytes && ! extension_loaded('gd')) {
            throw new \RuntimeException(
                'Ukuran foto melebihi batas maksimal ' . round($maxBytes / 1024) . ' KB dan ekstensi PHP GD belum aktif untuk kompresi server.'
            );
        }

        $filename = date('Y/m/') . Str::uuid()->toString() . '.' . $ext;
        $key = trim($directory, '/') . '/' . $filename;

        $disk = $this->resolveDisk();
        Storage::disk($disk)->put($key, $finalBytes, [
            'ContentType' => $mime,
        ]);

        return [
            'path' => $key,
            'disk' => $disk,
            'mime_type' => $mime,
            'original_bytes' => $originalBytes,
            'stored_bytes' => strlen($finalBytes),
        ];
    }

    public function getTemporaryUrl(?string $path, int $minutes = 30): ?string
    {
        if (! $path) {
            return null;
        }

        $disk = $this->resolveDisk();
        if ($disk === 'r2') {
            return Storage::disk('r2')->temporaryUrl($path, now()->addMinutes($minutes));
        }

        return Storage::disk($disk)->url($path);
    }

    private function resolveDisk(): string
    {
        $r2Endpoint = env('R2_ENDPOINT');
        $r2Key = env('R2_ACCESS_KEY_ID');

        return (! empty($r2Endpoint) && ! empty($r2Key)) ? 'r2' : 'public';
    }

    private function compressSameFormat(string $rawBytes, string $mime, int $maxBytes): string
    {
        if (strlen($rawBytes) <= $maxBytes || ! extension_loaded('gd')) {
            return $rawBytes;
        }

        $image = @imagecreatefromstring($rawBytes);
        if (! $image) {
            return $rawBytes;
        }

        $width = imagesx($image);
        $height = imagesy($image);

        // Resize awal jika dimensi melebihi MAX_DIMENSION
        $image = $this->resizeIfLarger($image, $width, $height, self::MAX_DIMENSION);

        if ($mime === 'image/png') {
            imagesavealpha($image, true);
            $encoded = $this->encodeGd($image, $mime, 9);
            // Jika PNG masih > maxBytes, perkecil dimensi bertahap sambil tetap mempertahankan format PNG
            $scale = 0.8;
            while (strlen($encoded) > $maxBytes && $scale >= 0.4) {
                $scaled = $this->resizeIfLarger(
                    $image,
                    imagesx($image),
                    imagesy($image),
                    (int) (max(imagesx($image), imagesy($image)) * $scale)
                );
                imagesavealpha($scaled, true);
                $encoded = $this->encodeGd($scaled, $mime, 9);
                imagedestroy($scaled);
                $scale -= 0.15;
            }
            imagedestroy($image);

            return $encoded;
        }

        // JPEG / WebP: turunkan quality bertahap (tetap format sama)
        $encoded = $rawBytes;
        foreach ([82, 70, 58, 45, 35] as $quality) {
            $encoded = $this->encodeGd($image, $mime, $quality);
            if (strlen($encoded) <= $maxBytes) {
                break;
            }
        }

        imagedestroy($image);

        return $encoded;
    }

    private function resizeIfLarger($image, int $width, int $height, int $maxDim)
    {
        if ($width <= $maxDim && $height <= $maxDim) {
            return $image;
        }

        $ratio = min($maxDim / $width, $maxDim / $height);
        $newW = max(1, (int) round($width * $ratio));
        $newH = max(1, (int) round($height * $ratio));

        $resized = imagecreatetruecolor($newW, $newH);
        imagealphablending($resized, false);
        imagesavealpha($resized, true);
        imagecopyresampled($resized, $image, 0, 0, 0, 0, $newW, $newH, $width, $height);

        return $resized;
    }

    private function encodeGd($image, string $mime, int $quality): string
    {
        ob_start();
        if ($mime === 'image/png') {
            imagepng($image, null, 9);
        } elseif ($mime === 'image/webp' && function_exists('imagewebp')) {
            imagewebp($image, null, $quality);
        } else {
            imagejpeg($image, null, $quality);
        }

        return (string) ob_get_clean();
    }
}
