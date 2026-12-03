<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class RegionGeocodingTest extends TestCase
{
    public function test_location_search_returns_multiple_unique_indonesia_results_with_regions(): void
    {
        Cache::forget('geo_search_'.md5(mb_strtolower('Jakarta, Indonesia')));
        Cache::forget('geocoding_provider_unavailable_photon');
        Http::preventStrayRequests();
        Http::fake([
            'photon.komoot.io/api/*' => Http::response([
                'features' => [
                    [
                        'geometry' => ['coordinates' => [106.8272, -6.1754]],
                        'properties' => [
                            'name' => 'Monas',
                            'city' => 'Jakarta Pusat',
                            'district' => 'Gambir',
                            'state' => 'DKI Jakarta',
                            'country' => 'Indonesia',
                        ],
                    ],
                    [
                        'geometry' => ['coordinates' => [106.8272001, -6.1754001]],
                        'properties' => [
                            'name' => 'Monas duplicate',
                            'city' => 'Jakarta Pusat',
                            'state' => 'DKI Jakarta',
                            'country' => 'Indonesia',
                        ],
                    ],
                    [
                        'geometry' => ['coordinates' => [106.8456, -6.2088]],
                        'properties' => [
                            'name' => 'Bundaran HI',
                            'city' => 'Jakarta Pusat',
                            'state' => 'DKI Jakarta',
                            'country' => 'Indonesia',
                        ],
                    ],
                    [
                        'geometry' => ['coordinates' => [103.8198, 1.3521]],
                        'properties' => [
                            'name' => 'Foreign result',
                            'country' => 'Singapore',
                        ],
                    ],
                ],
            ], 200),
        ]);

        $response = $this->actingAs(new User, 'sanctum')
            ->getJson('/api/regions/search?q=Jakarta');

        $response->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.display_name', 'Monas, Gambir, Jakarta Pusat, DKI Jakarta, Indonesia')
            ->assertJsonPath('data.0.province', 'DKI Jakarta')
            ->assertJsonPath('data.0.regency', 'Jakarta Pusat')
            ->assertJsonPath('data.0.district', 'Gambir');
        Http::assertSent(fn (Request $request) => $request['q'] === 'Jakarta, Indonesia'
            && (int) $request['limit'] === 10);
        Http::assertSentCount(1);
    }

    public function test_location_search_falls_back_to_nominatim_when_photon_has_no_indonesia_matches(): void
    {
        Cache::forget('geo_search_'.md5(mb_strtolower('Jayapura, Indonesia')));
        Cache::forget('geocoding_provider_unavailable_photon');
        Cache::forget('geocoding_provider_unavailable_nominatim');
        Http::preventStrayRequests();
        Http::fake([
            'photon.komoot.io/api/*' => Http::response(['features' => []], 200),
            'nominatim.openstreetmap.org/search*' => Http::response([
                [
                    'lat' => '-2.5337',
                    'lon' => '140.7181',
                    'display_name' => 'Jayapura, Papua, Indonesia',
                    'address' => [
                        'state' => 'Papua',
                        'city' => 'Jayapura',
                        'city_district' => 'Jayapura Utara',
                        'village' => 'Gurabesi',
                    ],
                ],
                [
                    'lat' => '-2.5412',
                    'lon' => '140.7012',
                    'display_name' => 'Jayapura Selatan, Papua, Indonesia',
                    'address' => [
                        'state' => 'Papua',
                        'city' => 'Jayapura',
                        'city_district' => 'Jayapura Selatan',
                    ],
                ],
            ], 200),
        ]);

        $response = $this->actingAs(new User, 'sanctum')
            ->getJson('/api/regions/search?q=Jayapura');

        $response->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.province', 'Papua')
            ->assertJsonPath('data.0.regency', 'Jayapura')
            ->assertJsonPath('data.0.district', 'Jayapura Utara')
            ->assertJsonPath('data.0.village', 'Gurabesi');
        Http::assertSent(fn (Request $request) => str_contains($request->url(), '/search')
            && $request['countrycodes'] === 'id'
            && $request['addressdetails'] === 1
            && $request['limit'] === 10);
    }

    public function test_location_search_returns_503_when_all_geocoding_providers_fail(): void
    {
        Cache::forget('geo_search_'.md5(mb_strtolower('Indonesia')));
        Cache::forget('geocoding_provider_unavailable_photon');
        Cache::forget('geocoding_provider_unavailable_nominatim');
        Http::preventStrayRequests();
        Http::fake([
            'photon.komoot.io/api/*' => Http::response([], 503),
            'nominatim.openstreetmap.org/search*' => Http::response([], 503),
        ]);

        $response = $this->actingAs(new User, 'sanctum')
            ->getJson('/api/regions/search?q=Indonesia');

        $response->assertStatus(503)
            ->assertJsonPath('code', 'geocoding_unavailable');
    }

    public function test_location_search_returns_an_empty_result_when_providers_find_no_match(): void
    {
        Cache::forget('geo_search_'.md5(mb_strtolower('Unknown place, Indonesia')));
        Cache::forget('geocoding_provider_unavailable_photon');
        Cache::forget('geocoding_provider_unavailable_nominatim');
        Http::preventStrayRequests();
        Http::fake([
            'photon.komoot.io/api/*' => Http::response(['features' => []], 200),
            'nominatim.openstreetmap.org/search*' => Http::response([], 200),
        ]);

        $response = $this->actingAs(new User, 'sanctum')
            ->getJson('/api/regions/search?q=Unknown%20place');

        $response->assertOk()
            ->assertJsonPath('data', [])
            ->assertJsonPath('message', 'Lokasi tidak ditemukan di Indonesia.');
    }

    public function test_forward_geocoding_falls_back_to_photon_when_nominatim_has_no_match(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            'nominatim.openstreetmap.org/search*' => Http::response([], 200),
            'photon.komoot.io/api/*' => Http::response([
                'features' => [[
                    'geometry' => ['coordinates' => [140.7, -2.53]],
                    'properties' => ['name' => 'Jayapura'],
                ]],
            ], 200),
        ]);

        $response = $this->actingAs(new User, 'sanctum')
            ->getJson('/api/regions/geocode?q=Jayapura%2C%20Papua%2C%20Indonesia');

        $response->assertOk()
            ->assertJsonPath('data.lat', -2.53)
            ->assertJsonPath('data.lng', 140.7);
    }

    public function test_forward_geocoding_returns_an_empty_result_when_both_providers_find_no_match(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            'nominatim.openstreetmap.org/search*' => Http::response([], 200),
            'photon.komoot.io/api/*' => Http::response(['features' => []], 200),
        ]);

        $response = $this->actingAs(new User, 'sanctum')
            ->getJson('/api/regions/geocode?q=Unknown%20Location');

        $response->assertOk()->assertJsonPath('data', null);
    }

    public function test_returns_503_when_both_forward_geocoding_providers_fail(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            'nominatim.openstreetmap.org/search*' => Http::response([], 503),
            'photon.komoot.io/api/*' => Http::response([], 503),
        ]);

        $response = $this->actingAs(new User, 'sanctum')
            ->getJson('/api/regions/geocode?q=Jakarta');

        $response->assertStatus(503)
            ->assertJsonPath('message', 'Layanan pencarian lokasi sementara tidak tersedia.');

        $retryResponse = $this->actingAs(new User, 'sanctum')
            ->getJson('/api/regions/geocode?q=Bandung');

        $retryResponse->assertStatus(503)
            ->assertHeader('Retry-After', '60');
        Http::assertSentCount(2);
    }

    public function test_forward_geocoding_finds_locations_outside_java(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            'nominatim.openstreetmap.org/search*' => Http::response([[
                'lat' => '-2.5337',
                'lon' => '140.7181',
                'display_name' => 'Jayapura, Papua, Indonesia',
            ]], 200),
        ]);

        $response = $this->actingAs(new User, 'sanctum')
            ->getJson('/api/regions/geocode?q=Jayapura%2C%20Papua%2C%20Indonesia');

        $response->assertOk()
            ->assertJsonPath('data.lat', -2.5337)
            ->assertJsonPath('data.lng', 140.7181);
        Http::assertSent(fn (Request $request) => $request['countrycodes'] === 'id'
            && $request['q'] === 'Jayapura, Papua, Indonesia');
    }

    public function test_forward_geocoding_tries_fallback_queries(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            'nominatim.openstreetmap.org/search*' => Http::sequence()
                ->push([], 200)
                ->push([[
                    'lat' => '-2.5337',
                    'lon' => '140.7181',
                    'display_name' => 'Jayapura, Papua, Indonesia',
                ]], 200),
            'photon.komoot.io/api/*' => Http::response(['features' => []], 200),
        ]);

        $response = $this->actingAs(new User, 'sanctum')
            ->getJson('/api/regions/geocode?q=Kelurahan%2C%20Distrik%2C%20Kota%2C%20Provinsi%2C%20Indonesia&fallback_q=Distrik%2C%20Kota%2C%20Provinsi%2C%20Indonesia');

        $response->assertOk()->assertJsonPath('data.lat', -2.5337);
        Http::assertSent(fn (Request $request) => $request['q'] === 'Distrik, Kota, Provinsi, Indonesia');
    }

    public function test_region_list_returns_service_unavailable_when_provider_returns_no_data(): void
    {
        Cache::forget('wilayah_provinces');
        Http::preventStrayRequests();
        Http::fake([
            'www.emsifa.com/api-wilayah-indonesia/api/provinces.json' => Http::response([], 200),
        ]);

        $response = $this->actingAs(new User, 'sanctum')
            ->getJson('/api/regions/provinces');

        $response->assertStatus(503)
            ->assertJsonPath('code', 'regions_unavailable')
            ->assertHeader('Retry-After', '60');
    }

    public function test_reverse_geocoding_resolves_locations_outside_java(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            'nominatim.openstreetmap.org/reverse*' => Http::response([
                'display_name' => 'Merauke, Papua Selatan, Indonesia',
                'address' => [
                    'state' => 'Papua Selatan',
                    'city' => 'Merauke',
                    'suburb' => 'Mandala',
                    'village' => 'Samkai',
                ],
            ], 200),
        ]);

        $response = $this->actingAs(new User, 'sanctum')
            ->getJson('/api/regions/reverse-geocode?lat=-8.4932&lng=140.4018');

        $response->assertOk()
            ->assertJsonPath('data.province', 'Papua Selatan')
            ->assertJsonPath('data.regency', 'Merauke')
            ->assertJsonPath('data.district', 'Mandala')
            ->assertJsonPath('data.village', 'Samkai');
    }

    public function test_reverse_geocoding_reports_unavailable_with_http_503(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            'nominatim.openstreetmap.org/reverse*' => Http::response([], 503),
            'photon.komoot.io/reverse*' => Http::response([], 503),
        ]);

        $response = $this->actingAs(new User, 'sanctum')
            ->getJson('/api/regions/reverse-geocode?lat=-8.4932&lng=140.4018');

        $response->assertStatus(503)
            ->assertJsonPath('code', 'geocoding_unavailable')
            ->assertHeader('Retry-After', '60');
    }

    public function test_reverse_geocoding_falls_back_to_photon_when_nominatim_fails(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            'nominatim.openstreetmap.org/reverse*' => Http::response([], 503),
            'photon.komoot.io/reverse*' => Http::response([
                'features' => [[
                    'geometry' => ['coordinates' => [140.4018, -8.4932]],
                    'properties' => [
                        'name' => 'Merauke',
                        'city' => 'Merauke',
                        'state' => 'Papua Selatan',
                    ],
                ]],
            ], 200),
        ]);

        $response = $this->actingAs(new User, 'sanctum')
            ->getJson('/api/regions/reverse-geocode?lat=-8.4932&lng=140.4018');

        $response->assertOk()
            ->assertJsonPath('data.regency', 'Merauke')
            ->assertJsonPath('data.province', 'Papua Selatan');
    }
}
