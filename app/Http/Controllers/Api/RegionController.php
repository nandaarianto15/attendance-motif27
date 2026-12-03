<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;

class RegionController extends Controller
{
    private const BASE_URL = 'https://www.emsifa.com/api-wilayah-indonesia/api';

    public function provinces(): JsonResponse
    {
        $data = $this->fetchRegionList('wilayah_provinces', self::BASE_URL . '/provinces.json');
        return response()->json(['data' => $data]);
    }

    public function regencies(string $provinceId): JsonResponse
    {
        $cleanId = preg_replace('/[^0-9]/', '', $provinceId);
        if (!$cleanId) {
            return response()->json(['data' => []]);
        }

        $data = $this->fetchRegionList(
            "wilayah_regencies_{$cleanId}",
            self::BASE_URL . "/regencies/{$cleanId}.json"
        );
        return response()->json(['data' => $data]);
    }

    public function districts(string $regencyId): JsonResponse
    {
        $cleanId = preg_replace('/[^0-9]/', '', $regencyId);
        if (!$cleanId) {
            return response()->json(['data' => []]);
        }

        $data = $this->fetchRegionList(
            "wilayah_districts_{$cleanId}",
            self::BASE_URL . "/districts/{$cleanId}.json"
        );
        return response()->json(['data' => $data]);
    }

    public function villages(string $districtId): JsonResponse
    {
        $cleanId = preg_replace('/[^0-9]/', '', $districtId);
        if (!$cleanId) {
            return response()->json(['data' => []]);
        }

        $data = $this->fetchRegionList(
            "wilayah_villages_{$cleanId}",
            self::BASE_URL . "/villages/{$cleanId}.json"
        );
        return response()->json(['data' => $data]);
    }

    public function geocode(Request $request): JsonResponse
    {
        $queries = array_values(array_filter([
            trim($request->string('q')->toString()),
            trim($request->string('fallback_q')->toString()),
            trim($request->string('fallback_q2')->toString()),
        ]));

        if (empty($queries)) {
            return response()->json(['message' => 'Query alamat tidak boleh kosong.'], 422);
        }

        foreach ($queries as $q) {
            $cacheKey = 'geo_fwd_' . md5(mb_strtolower($q));
            $cached = Cache::get($cacheKey);
            if (is_array($cached) && !empty($cached)) {
                return response()->json(['data' => $cached]);
            }

            $json = $this->httpGetJson('https://nominatim.openstreetmap.org/search', [
                'format' => 'jsonv2',
                'countrycodes' => 'id',
                'limit' => 1,
                'q' => $q,
            ], [
                'User-Agent' => 'RoadshowMotif27/1.0 (attendance-motif27)',
            ]);

            if (!empty($json[0]['lat']) && !empty($json[0]['lon'])) {
                $result = [
                    'lat' => round((float) $json[0]['lat'], 7),
                    'lng' => round((float) $json[0]['lon'], 7),
                    'display_name' => $json[0]['display_name'] ?? $q,
                ];
                Cache::put($cacheKey, $result, now()->addDays(7));
                return response()->json(['data' => $result]);
            }
        }

        return response()->json([
            'message' => 'Koordinat lokasi tidak ditemukan untuk alamat tersebut.',
        ], 404);
    }

    public function reverseGeocode(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'lat' => ['required', 'numeric', 'between:-90,90'],
            'lng' => ['required', 'numeric', 'between:-180,180'],
        ]);

        $lat = round((float) $validated['lat'], 6);
        $lng = round((float) $validated['lng'], 6);
        $cacheKey = "geo_rev_{$lat}_{$lng}";

        $cached = Cache::get($cacheKey);
        if (is_array($cached) && !empty($cached)) {
            return response()->json(['data' => $cached]);
        }

        $data = $this->httpGetJson('https://nominatim.openstreetmap.org/reverse', [
            'format' => 'jsonv2',
            'lat' => $lat,
            'lon' => $lng,
            'addressdetails' => 1,
            'accept-language' => 'id',
        ], [
            'User-Agent' => 'RoadshowMotif27/1.0 (attendance-motif27)',
        ]);

        if (empty($data) || !is_array($data)) {
            return response()->json([
                'message' => 'Alamat tidak dapat ditemukan dari koordinat tersebut.',
            ], 404);
        }

        $addr = $data['address'] ?? [];
        $result = [
            'province' => $addr['state'] ?? $addr['region'] ?? '',
            'regency' => $addr['city'] ?? $addr['county'] ?? $addr['municipality'] ?? $addr['town'] ?? $addr['regency'] ?? '',
            'district' => $addr['city_district'] ?? $addr['district'] ?? $addr['subdistrict'] ?? $addr['suburb'] ?? '',
            'village' => $addr['village'] ?? $addr['neighbourhood'] ?? $addr['quarter'] ?? $addr['hamlet'] ?? '',
            'address' => $data['display_name'] ?? '',
        ];

        Cache::put($cacheKey, $result, now()->addDays(7));

        return response()->json(['data' => $result]);
    }

    private function fetchRegionList(string $cacheKey, string $url): array
    {
        $cached = Cache::get($cacheKey);
        if (is_array($cached) && !empty($cached)) {
            return $cached;
        }

        $json = $this->httpGetJson($url);
        if (is_array($json) && !empty($json)) {
            $mapped = collect($json)
                ->map(fn ($item) => [
                    'id' => (string) ($item['id'] ?? ''),
                    'name' => (string) ($item['name'] ?? ''),
                ])
                ->filter(fn ($item) => $item['id'] !== '' && $item['name'] !== '')
                ->values()
                ->all();

            if (!empty($mapped)) {
                Cache::put($cacheKey, $mapped, now()->addDays(7));
                return $mapped;
            }
        }

        return [];
    }

    private function httpGetJson(string $url, array $query = [], array $headers = []): mixed
    {
        try {
            $res = Http::withHeaders($headers)->timeout(10)->get($url, $query);
            if ($res->successful()) {
                return $res->json();
            }
        } catch (\Throwable) {
            // Fallback for Windows local environments missing curl.cainfo CA bundle
            try {
                $res = Http::withoutVerifying()->withHeaders($headers)->timeout(10)->get($url, $query);
                if ($res->successful()) {
                    return $res->json();
                }
            } catch (\Throwable) {
                return null;
            }
        }

        return null;
    }
}
