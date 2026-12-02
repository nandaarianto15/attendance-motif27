<?php

namespace App\Services;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class ImageWatermarkService
{
    /**
     * Save uploaded attendance image with a permanent timestamp, location, and GPS overlay.
     */
    public function storeWithTimestampOverlay(
        UploadedFile $file,
        string $directory,
        array $meta
    ): string {
        $rawBytes = file_get_contents($file->getRealPath());
        $src = @imagecreatefromstring($rawBytes);

        if (!$src) {
            // Fallback if GD cannot parse
            return $file->store($directory, 'public');
        }

        $origWidth = imagesx($src);
        $origHeight = imagesy($src);

        // Resize proportionally if larger than 1440px wide
        $maxWidth = 1440;
        if ($origWidth > $maxWidth) {
            $newWidth = $maxWidth;
            $newHeight = (int) round($origHeight * ($maxWidth / $origWidth));
            $img = imagecreatetruecolor($newWidth, $newHeight);
            imagecopyresampled($img, $src, 0, 0, 0, 0, $newWidth, $newHeight, $origWidth, $origHeight);
            imagedestroy($src);
        } else {
            $img = $src;
            $newWidth = $origWidth;
            $newHeight = $origHeight;
        }

        // Draw permanent dark semi-transparent footer bar
        imagealphablending($img, true);
        $barHeight = max(86, (int) round($newHeight * 0.14));
        $barY = max(0, $newHeight - $barHeight);

        $bgColor = imagecolorallocatealpha($img, 15, 18, 24, 30);
        imagefilledrectangle($img, 0, $barY, $newWidth, $newHeight, $bgColor);

        // Red-orange Honda accent stripe on the left of the overlay bar
        $accentColor = imagecolorallocate($img, 220, 38, 38);
        imagefilledrectangle($img, 0, $barY, 8, $newHeight, $accentColor);

        $white = imagecolorallocate($img, 255, 255, 255);
        $muted = imagecolorallocate($img, 209, 213, 219);
        $orange = imagecolorallocate($img, 251, 146, 60);

        $lines = [
            ['text' => strtoupper($meta['type'] ?? 'ABSENSI') . ' | ' . ($meta['timestamp'] ?? now()->format('d M Y H:i:s')), 'color' => $orange],
            ['text' => 'Event: ' . ($meta['event_name'] ?? '-') . ' (' . ($meta['personnel_name'] ?? '-') . ')', 'color' => $white],
            ['text' => 'Lokasi: ' . ($meta['location'] ?? '-') . ' | GPS: ' . ($meta['gps'] ?? '-'), 'color' => $muted],
        ];

        $font = 4; // built-in GD font (clean & always available without TTF path issues)
        $lineSpacing = max(18, (int) floor(($barHeight - 16) / count($lines)));
        $y = $barY + 12;

        foreach ($lines as $line) {
            $text = mb_strimwidth($line['text'], 0, 95, '...');
            imagestring($img, $font, 20, $y, $text, $line['color']);
            $y += $lineSpacing;
        }

        $filename = Str::uuid()->toString() . '.jpg';
        $relativePath = trim($directory, '/') . '/' . $filename;

        ob_start();
        imagejpeg($img, null, 88);
        $encoded = ob_get_clean();
        imagedestroy($img);

        Storage::disk('public')->put($relativePath, $encoded);

        return $relativePath;
    }
}
