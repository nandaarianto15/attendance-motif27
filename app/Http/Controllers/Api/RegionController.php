<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class RegionController extends Controller
{
    private const BASE_URL = 'https://www.emsifa.com/api-wilayah-indonesia/api';

    private const GEOCODING_UNAVAILABLE = 'Layanan pencarian lokasi sementara tidak tersedia.';

    public function provinces(): JsonResponse
    {
        return $this->fetchRegionList('wilayah_provinces', self::BASE_URL.'/provinces.json');
    }

    public function regencies(string $provinceId): JsonResponse
    {
        $cleanId = preg_replace('/[^0-9]/', '', $provinceId);
        if (! $cleanId) {
            return response()->json(['data' => []]);
        }

        return $this->fetchRegionList(
            "wilayah_regencies_{$cleanId}",
            self::BASE_URL."/regencies/{$cleanId}.json"
        );
    }

    public function districts(string $regencyId): JsonResponse
    {
        $cleanId = preg_replace('/[^0-9]/', '', $regencyId);
        if (! $cleanId) {
            return response()->json(['data' => []]);
        }

        return $this->fetchRegionList(
            "wilayah_districts_{$cleanId}",
            self::BASE_URL."/districts/{$cleanId}.json"
        );
    }

    public function villages(string $districtId): JsonResponse
    {
        $cleanId = preg_replace('/[^0-9]/', '', $districtId);
        if (! $cleanId) {
            return response()->json(['data' => []]);
        }

        return $this->fetchRegionList(
            "wilayah_villages_{$cleanId}",
            self::BASE_URL."/villages/{$cleanId}.json"
        );
    }

    public function geocode(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'q' => ['required', 'string', 'max:255'],
            'fallback_q' => ['nullable', 'string', 'max:255'],
            'fallback_q2' => ['nullable', 'string', 'max:255'],
        ]);
        $queries = array_values(array_unique(array_filter(array_map(
            'trim',
            [$validated['q'], $validated['fallback_q'] ?? '', $validated['fallback_q2'] ?? '']
        ))));
        $providerAvailable = false;

        foreach ($queries as $q) {
            $cacheKey = 'geo_fwd_'.md5(mb_strtolower($q));
            $cached = Cache::get($cacheKey);
            if (is_array($cached) && isset($cached['lat'], $cached['lng'])) {
                return response()->json(['data' => $cached]);
            }

            $nominatim = $this->geocodingProviderGetJson('nominatim', rtrim(config('services.geocoding.nominatim_url'), '/').'/search', [
                'format' => 'jsonv2',
                'countrycodes' => 'id',
                'limit' => 1,
                'q' => $q,
            ]);
            $providerAvailable = $providerAvailable || $nominatim !== null;

            $result = $this->findNominatimForwardResult($nominatim, $q);
            if ($result) {
                Cache::put($cacheKey, $result, now()->addDays(7));

                return response()->json(['data' => $result]);
            }

            $photon = $this->geocodingProviderGetJson('photon', rtrim(config('services.geocoding.photon_url'), '/').'/api/', [
                'q' => $q,
                'limit' => 1,
                'lang' => 'id',
            ]);
            $providerAvailable = $providerAvailable || $photon !== null;

            $result = $this->findPhotonForwardResult($photon, $q);
            if ($result) {
                Cache::put($cacheKey, $result, now()->addDays(7));

                return response()->json(['data' => $result]);
            }
        }

        if (! $providerAvailable) {
            return $this->geocodingUnavailableResponse();
        }

        return response()->json([
            'data' => null,
            'message' => 'Koordinat lokasi tidak ditemukan untuk alamat tersebut.',
        ]);
    }

    public function search(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'q' => ['required', 'string', 'min:2', 'max:255'],
        ]);
        $query = trim($validated['q']);
        $searchQuery = preg_match('/(?:^|,)\s*indonesia$/i', $query)
            ? $query
            : $query.', Indonesia';
        $cacheKey = 'geo_search_'.md5(mb_strtolower($searchQuery));
        $cached = Cache::get($cacheKey);
        if (is_array($cached)) {
            return response()->json(['data' => $cached]);
        }

        $photon = $this->geocodingProviderGetJson(
            'photon',
            rtrim(config('services.geocoding.photon_url'), '/').'/api/',
            [
                'q' => $searchQuery,
                'limit' => 10,
                'lang' => 'id',
            ]
        );
        $providerAvailable = $photon !== null;
        $results = $this->findPhotonForwardResults($photon, $searchQuery);

        if ($results === []) {
            $nominatim = $this->geocodingProviderGetJson(
                'nominatim',
                rtrim(config('services.geocoding.nominatim_url'), '/').'/search',
                [
                    'format' => 'jsonv2',
                    'addressdetails' => 1,
                    'countrycodes' => 'id',
                    'limit' => 10,
                    'q' => $searchQuery,
                ]
            );
            $providerAvailable = $providerAvailable || $nominatim !== null;
            $results = $this->findNominatimForwardResults($nominatim, $searchQuery);
        }

        $results = $this->deduplicateLocationResults($results);
        if (! $providerAvailable) {
            return $this->geocodingUnavailableResponse();
        }

        Cache::put(
            $cacheKey,
            $results,
            $results === [] ? now()->addMinutes(10) : now()->addDays(7)
        );

        return response()->json([
            'data' => $results,
            'message' => $results === [] ? 'Lokasi tidak ditemukan di Indonesia.' : null,
        ]);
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
        if (is_array($cached) && ! empty($cached)) {
            return response()->json(['data' => $cached]);
        }

        $data = $this->geocodingProviderGetJson('nominatim', rtrim(config('services.geocoding.nominatim_url'), '/').'/reverse', [
            'format' => 'jsonv2',
            'lat' => $lat,
            'lon' => $lng,
            'addressdetails' => 1,
            'accept-language' => 'id',
        ]);
        $providerAvailable = $data !== null;

        $addr = $data['address'] ?? null;
        if (is_array($addr) && ! empty($addr)) {
            $result = [
                'province' => $addr['state'] ?? $addr['region'] ?? '',
                'regency' => $addr['city'] ?? $addr['county'] ?? $addr['municipality'] ?? $addr['state_district'] ?? $addr['town'] ?? $addr['regency'] ?? '',
                'district' => $addr['city_district'] ?? $addr['district'] ?? $addr['subdistrict'] ?? $addr['borough'] ?? $addr['suburb'] ?? '',
                'village' => $addr['village'] ?? $addr['neighbourhood'] ?? $addr['quarter'] ?? $addr['hamlet'] ?? $addr['residential'] ?? '',
                'address' => $data['display_name'] ?? '',
            ];

            Cache::put($cacheKey, $result, now()->addDays(7));

            return response()->json(['data' => $result]);
        }

        $photon = $this->geocodingProviderGetJson('photon', rtrim(config('services.geocoding.photon_url'), '/').'/reverse', [
            'lat' => $lat,
            'lon' => $lng,
            'lang' => 'id',
        ]);
        $providerAvailable = $providerAvailable || $photon !== null;
        $result = $this->findPhotonReverseResult($photon);

        if ($result) {
            Cache::put($cacheKey, $result, now()->addDays(7));

            return response()->json(['data' => $result]);
        }

        if (! $providerAvailable) {
            return $this->geocodingUnavailableResponse();
        }

        return response()->json([
            'data' => null,
            'message' => 'Alamat tidak dapat ditemukan dari koordinat tersebut.',
        ]);
    }

    private function fetchRegionList(string $cacheKey, string $url): JsonResponse
    {
        $cached = Cache::get($cacheKey);
        if (is_array($cached) && ! empty($cached)) {
            return response()->json(['data' => $cached]);
        }

        $json = $this->httpGetJson($url);
        if (is_array($json) && ! empty($json)) {
            $mapped = collect($json)
                ->map(fn ($item) => [
                    'id' => (string) ($item['id'] ?? ''),
                    'name' => (string) ($item['name'] ?? ''),
                ])
                ->filter(fn ($item) => $item['id'] !== '' && $item['name'] !== '')
                ->values()
                ->all();

            if (! empty($mapped)) {
                Cache::put($cacheKey, $mapped, now()->addDays(7));

                return response()->json(['data' => $mapped]);
            }
        }

        if ($json !== null) {
            Log::warning('External Indonesian region provider returned no usable data.', [
                'host' => parse_url($url, PHP_URL_HOST),
            ]);
        }

        return response()->json([
            'message' => 'Layanan data wilayah sementara tidak tersedia.',
            'code' => 'regions_unavailable',
        ], 503, ['Retry-After' => (string) max(1, (int) config('services.geocoding.failure_cooldown_seconds', 60))]);
    }

    private function findNominatimForwardResult(?array $data, string $query): ?array
    {
        $location = $data[0] ?? null;
        if (! is_array($location)) {
            return null;
        }

        return $this->coordinateResult(
            $location['lat'] ?? null,
            $location['lon'] ?? null,
            $location['display_name'] ?? $query
        );
    }

    private function findPhotonForwardResult(?array $data, string $query): ?array
    {
        $feature = $data['features'][0] ?? null;
        $coordinates = is_array($feature) ? ($feature['geometry']['coordinates'] ?? null) : null;
        if (! is_array($coordinates) || count($coordinates) < 2) {
            return null;
        }

        $properties = $feature['properties'] ?? [];

        return $this->coordinateResult(
            $coordinates[1] ?? null,
            $coordinates[0] ?? null,
            $properties['name'] ?? $query
        );
    }

    private function findNominatimForwardResults(?array $data, string $query): array
    {
        return collect($data ?? [])
            ->map(function ($location) use ($query): ?array {
                if (! is_array($location)) {
                    return null;
                }

                $result = $this->coordinateResult(
                    $location['lat'] ?? null,
                    $location['lon'] ?? null,
                    $location['display_name'] ?? $query
                );
                if ($result === null) {
                    return null;
                }

                $address = is_array($location['address'] ?? null) ? $location['address'] : [];

                return array_merge($result, [
                    'province' => $this->firstStringValue($address, ['state', 'region', 'province']),
                    'regency' => $this->firstStringValue($address, [
                        'city', 'county', 'municipality', 'state_district', 'town', 'regency',
                    ]),
                    'district' => $this->firstStringValue($address, [
                        'city_district', 'district', 'subdistrict', 'borough', 'suburb',
                    ]),
                    'village' => $this->firstStringValue($address, [
                        'village', 'neighbourhood', 'quarter', 'hamlet', 'residential',
                    ]),
                    'address' => $result['display_name'],
                ]);
            })
            ->filter()
            ->values()
            ->all();
    }

    private function findPhotonForwardResults(?array $data, string $query): array
    {
        return collect($data['features'] ?? [])
            ->map(function ($feature) use ($query): ?array {
                if (! is_array($feature)) {
                    return null;
                }

                $properties = is_array($feature['properties'] ?? null) ? $feature['properties'] : [];
                $coordinates = $feature['geometry']['coordinates'] ?? null;
                if (! is_array($coordinates) || count($coordinates) < 2) {
                    return null;
                }
                if (! $this->isIndonesianPhotonResult(
                    $properties,
                    $query,
                    $coordinates[1] ?? null,
                    $coordinates[0] ?? null
                )) {
                    return null;
                }

                $streetAddress = implode(' ', array_filter([
                    $this->firstStringValue($properties, ['housenumber']),
                    $this->firstStringValue($properties, ['street']),
                ]));
                $addressParts = array_filter([
                    $this->firstStringValue($properties, ['name']),
                    $streetAddress,
                    $this->firstStringValue($properties, ['district']),
                    $this->firstStringValue($properties, ['suburb']),
                    $this->firstStringValue($properties, ['city', 'county', 'municipality']),
                    $this->firstStringValue($properties, ['state']),
                    $this->firstStringValue($properties, ['country']),
                ]);
                $displayName = implode(', ', array_values(array_unique($addressParts)));
                $result = $this->coordinateResult(
                    $coordinates[1] ?? null,
                    $coordinates[0] ?? null,
                    $displayName !== '' ? $displayName : $query
                );
                if ($result === null) {
                    return null;
                }

                return array_merge($result, [
                    'province' => $this->firstStringValue($properties, ['state', 'region']),
                    'regency' => $this->firstStringValue($properties, [
                        'city', 'county', 'municipality', 'state_district', 'town',
                    ]),
                    'district' => $this->firstStringValue($properties, [
                        'district', 'city_district', 'subdistrict', 'borough',
                    ]),
                    'village' => $this->firstStringValue($properties, [
                        'locality', 'neighbourhood', 'village', 'hamlet', 'suburb',
                    ]),
                    'address' => $result['display_name'],
                ]);
            })
            ->filter()
            ->values()
            ->all();
    }

    private function isIndonesianPhotonResult(
        array $properties,
        string $query,
        mixed $latitude,
        mixed $longitude
    ): bool {
        $country = mb_strtolower($this->firstStringValue($properties, ['country']));
        if ($country !== '') {
            return in_array($country, ['indonesia', 'republic of indonesia', 'republik indonesia', 'id'], true);
        }

        return preg_match('/(?:^|,)\s*indonesia$/i', $query) === 1
            && is_numeric($latitude)
            && is_numeric($longitude)
            && (float) $latitude >= -11.1
            && (float) $latitude <= 6.3
            && (float) $longitude >= 94.5
            && (float) $longitude <= 141.2;
    }

    private function firstStringValue(array $values, array $keys): string
    {
        foreach ($keys as $key) {
            $value = $values[$key] ?? null;
            if (is_string($value) && trim($value) !== '') {
                return trim($value);
            }
        }

        return '';
    }

    private function deduplicateLocationResults(array $results): array
    {
        $unique = [];
        $seenCoordinates = [];
        $seenDisplayNames = [];

        foreach ($results as $result) {
            $coordinateKey = number_format($result['lat'], 5, '.', '').':'.number_format($result['lng'], 5, '.', '');
            $displayName = mb_strtolower(trim((string) ($result['display_name'] ?? '')));
            $displayName = preg_replace('/\s+/u', ' ', $displayName) ?? $displayName;
            if (isset($seenCoordinates[$coordinateKey]) || ($displayName !== '' && isset($seenDisplayNames[$displayName]))) {
                continue;
            }

            $seenCoordinates[$coordinateKey] = true;
            if ($displayName !== '') {
                $seenDisplayNames[$displayName] = true;
            }
            $unique[] = $result;
        }

        return array_slice($unique, 0, 10);
    }

    private function findPhotonReverseResult(?array $data): ?array
    {
        $properties = $data['features'][0]['properties'] ?? null;
        if (! is_array($properties)) {
            return null;
        }

        $addressParts = array_filter([
            $properties['name'] ?? null,
            $properties['street'] ?? null,
            $properties['city'] ?? null,
            $properties['county'] ?? null,
            $properties['state'] ?? null,
            $properties['country'] ?? null,
        ]);
        $addressParts = array_values(array_unique($addressParts));
        if ($addressParts === []) {
            return null;
        }

        return [
            'province' => $properties['state'] ?? '',
            'regency' => $properties['city'] ?? $properties['county'] ?? $properties['municipality'] ?? '',
            'district' => $properties['district'] ?? $properties['suburb'] ?? '',
            'village' => $properties['locality'] ?? $properties['neighbourhood'] ?? '',
            'address' => implode(', ', $addressParts),
        ];
    }

    private function coordinateResult(mixed $latitude, mixed $longitude, mixed $displayName): ?array
    {
        if (! is_numeric($latitude) || ! is_numeric($longitude)) {
            return null;
        }

        return [
            'lat' => round((float) $latitude, 7),
            'lng' => round((float) $longitude, 7),
            'display_name' => is_string($displayName) && $displayName !== '' ? $displayName : '',
        ];
    }

    private function httpGetJson(string $url, array $query = []): ?array
    {
        try {
            $request = Http::acceptJson()
                ->withUserAgent((string) config('services.geocoding.user_agent'))
                ->connectTimeout((int) config('services.geocoding.connect_timeout', 2))
                ->timeout((int) config('services.geocoding.timeout', 5));

            if (PHP_OS_FAMILY === 'Windows' && defined('CURLSSLOPT_NATIVE_CA') && defined('CURLOPT_SSL_OPTIONS')) {
                $request = $request->withOptions([
                    'curl' => [
                        constant('CURLOPT_SSL_OPTIONS') => constant('CURLSSLOPT_NATIVE_CA'),
                    ],
                ]);
            }

            $res = $request->get($url, $query);
            if ($res->successful()) {
                $json = $res->json();

                return is_array($json) ? $json : null;
            }

            Log::warning('External region/geocoding provider returned an unsuccessful response.', [
                'host' => parse_url($url, PHP_URL_HOST),
                'status' => $res->status(),
            ]);
        } catch (ConnectionException $exception) {
            Log::warning('External region/geocoding request failed.', [
                'host' => parse_url($url, PHP_URL_HOST),
                'exception' => $exception::class,
            ]);
        }

        return null;
    }

    private function geocodingProviderGetJson(string $provider, string $url, array $query): ?array
    {
        $unavailableKey = "geocoding_provider_unavailable_{$provider}";
        if (Cache::has($unavailableKey)) {
            return null;
        }

        $data = $this->httpGetJson($url, $query);
        if ($data === null) {
            Cache::put(
                $unavailableKey,
                true,
                now()->addSeconds(max(1, (int) config('services.geocoding.failure_cooldown_seconds', 60)))
            );

            return null;
        }

        Cache::forget($unavailableKey);

        return $data;
    }

    private function geocodingUnavailableResponse(): JsonResponse
    {
        $retryAfter = max(1, (int) config('services.geocoding.failure_cooldown_seconds', 60));

        return response()->json([
            'message' => self::GEOCODING_UNAVAILABLE,
            'code' => 'geocoding_unavailable',
        ], 503, ['Retry-After' => (string) $retryAfter]);
    }
}
