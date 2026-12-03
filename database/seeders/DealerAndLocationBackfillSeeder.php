<?php

namespace Database\Seeders;

use App\Models\Dealer;
use App\Models\RoadshowEvent;
use Illuminate\Database\Seeder;

class DealerAndLocationBackfillSeeder extends Seeder
{
    public function run(): void
    {
        $dealersData = [
            [
                'name' => 'Daya Motor Cimahi',
                'pic_name' => 'Hendra Wijaya',
                'contact_name' => 'Daya Cimahi CS',
                'phone' => '0226654321',
                'address' => 'Jl. Jend. H. Amir Machmud No. 120, Cimahi',
            ],
            [
                'name' => 'Netral Jaya Motor Garut',
                'pic_name' => 'Asep Saepudin',
                'contact_name' => 'Netral Garut',
                'phone' => '0262234567',
                'address' => 'Jl. Ahmad Yani No. 45, Garut',
            ],
            [
                'name' => 'Bintang Motor Asia Afrika',
                'pic_name' => 'Rina Kartika',
                'contact_name' => 'Bintang Bandung',
                'phone' => '0224209876',
                'address' => 'Jl. Asia Afrika No. 88, Kota Bandung',
            ],
            [
                'name' => 'Mitra Jaya Sumedang',
                'pic_name' => 'Dadan Kusuma',
                'contact_name' => 'Mitra Sumedang',
                'phone' => '0261201122',
                'address' => 'Jl. Mayor Abdurahman No. 33, Sumedang',
            ],
            [
                'name' => 'Tunas Dwipa Matra Subang',
                'pic_name' => 'Fajar Pratama',
                'contact_name' => 'TDM Subang',
                'phone' => '0260412345',
                'address' => 'Jl. Otto Iskandardinata No. 15, Subang',
            ],
        ];

        foreach ($dealersData as $d) {
            Dealer::updateOrCreate(['name' => $d['name']], $d);
        }

        // Backfill existing events safely without overwriting user edits
        RoadshowEvent::whereNull('dealer_id')->get()->each(function ($ev) {
            if ($ev->dealer) {
                $dealer = Dealer::firstOrCreate(['name' => $ev->dealer], ['is_active' => true]);
                $ev->dealer_id = $dealer->id;
            }
            $ev->province = $ev->province ?: 'Jawa Barat';
            $ev->village = $ev->village ?: 'Pusat Kota';
            $ev->save();
        });
    }
}
