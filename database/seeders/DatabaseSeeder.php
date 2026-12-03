<?php

namespace Database\Seeders;

use App\Models\ActivityReport;
use App\Models\AppNotification;
use App\Models\Attendance;
use App\Models\Permission;
use App\Models\RoadshowEvent;
use App\Models\Role;
use App\Models\Team;
use App\Models\TeamMember;
use App\Models\User;
use App\Services\NotificationService;
use Carbon\Carbon;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        // 1. Permissions
        $permissionsData = [
            ['name' => 'dashboard.view', 'group' => 'Dashboard', 'description' => 'Melihat dashboard utama'],
            ['name' => 'events.view', 'group' => 'Events', 'description' => 'Melihat jadwal roadshow'],
            ['name' => 'events.create', 'group' => 'Events', 'description' => 'Membuat jadwal roadshow'],
            ['name' => 'events.update', 'group' => 'Events', 'description' => 'Mengubah jadwal roadshow'],
            ['name' => 'events.delete', 'group' => 'Events', 'description' => 'Menghapus jadwal roadshow'],
            ['name' => 'events.assign', 'group' => 'Events', 'description' => 'Assign team dan personil event'],
            ['name' => 'attendance.view', 'group' => 'Attendance', 'description' => 'Melihat data absensi'],
            ['name' => 'attendance.submit', 'group' => 'Attendance', 'description' => 'Melakukan check-in dan check-out'],
            ['name' => 'reports.view', 'group' => 'Reports', 'description' => 'Melihat laporan dan monitoring'],
            ['name' => 'reports.create', 'group' => 'Reports', 'description' => 'Membuat laporan Motif27'],
            ['name' => 'reports.update', 'group' => 'Reports', 'description' => 'Mengubah laporan Motif27'],
            ['name' => 'reports.delete', 'group' => 'Reports', 'description' => 'Menghapus laporan Motif27'],
            ['name' => 'reports.export', 'group' => 'Reports', 'description' => 'Ekspor laporan PDF dan Excel'],
            ['name' => 'teams.view', 'group' => 'Teams', 'description' => 'Melihat daftar team dan anggota'],
            ['name' => 'teams.manage', 'group' => 'Teams', 'description' => 'Mengelola team dan anggota'],
            ['name' => 'notifications.view', 'group' => 'Notifications', 'description' => 'Melihat notifikasi'],
            ['name' => 'users.manage', 'group' => 'Users', 'description' => 'Mengelola user dan RBAC'],
        ];

        $permMap = [];
        foreach ($permissionsData as $p) {
            $perm = Permission::updateOrCreate(['name' => $p['name']], $p);
            $permMap[$p['name']] = $perm->id;
        }

        // 2. Roles
        $superAdminRole = Role::updateOrCreate(
            ['name' => 'super_admin'],
            ['display_name' => 'Super Admin', 'description' => 'Full access ke seluruh sistem dan manajemen user']
        );
        $adminRole = Role::updateOrCreate(
            ['name' => 'admin'],
            ['display_name' => 'Admin', 'description' => 'Mengelola event, team, anggota, report, dan absensi']
        );
        $picRole = Role::updateOrCreate(
            ['name' => 'pic'],
            ['display_name' => 'PIC / Team Leader', 'description' => 'Mengelola event yang ditugaskan, absensi team, dan laporan']
        );
        $memberRole = Role::updateOrCreate(
            ['name' => 'member'],
            ['display_name' => 'Member', 'description' => 'Melihat jadwal dan aktivitas team']
        );

        $superAdminRole->permissions()->sync(array_values($permMap));
        $adminRole->permissions()->sync(collect($permMap)->except(['users.manage'])->values()->all());
        $picRole->permissions()->sync([
            $permMap['dashboard.view'],
            $permMap['events.view'],
            $permMap['events.update'],
            $permMap['attendance.view'],
            $permMap['attendance.submit'],
            $permMap['reports.view'],
            $permMap['reports.create'],
            $permMap['reports.update'],
            $permMap['reports.export'],
            $permMap['teams.view'],
            $permMap['notifications.view'],
        ]);
        $memberRole->permissions()->sync([
            $permMap['dashboard.view'],
            $permMap['events.view'],
            $permMap['attendance.view'],
            $permMap['attendance.submit'],
            $permMap['reports.view'],
            $permMap['reports.create'],
            $permMap['reports.update'],
            $permMap['notifications.view'],
        ]);

        // 3. Users (migrate legacy dummy domains safely if already seeded)
        $legacyEmailMap = [
            'superadmin@honda-roadshow.id' => 'superadmin.motif27@gmail.com',
            'admin@honda-roadshow.id' => 'admin.motif27@gmail.com',
            'pic@honda-roadshow.id' => 'pic.alpha.motif27@gmail.com',
            'pic.bravo@honda-roadshow.id' => 'pic.bravo.motif27@gmail.com',
            'member@honda-roadshow.id' => 'member.motif27@gmail.com',
        ];
        foreach ($legacyEmailMap as $oldEmail => $newEmail) {
            $legacyUser = User::where('email', $oldEmail)->first();
            if ($legacyUser && !User::where('email', $newEmail)->exists()) {
                $legacyUser->update(['email' => $newEmail]);
            }
        }

        $password = Hash::make('password');

        $superAdmin = User::updateOrCreate(
            ['email' => 'superadmin.motif27@gmail.com'],
            [
                'role_id' => $superAdminRole->id,
                'name' => 'Raka Pratama (Super Admin)',
                'phone' => '081234567890',
                'position' => 'Regional Manager',
                'is_active' => true,
                'password' => $password,
            ]
        );

        $admin = User::updateOrCreate(
            ['email' => 'admin.motif27@gmail.com'],
            [
                'role_id' => $adminRole->id,
                'name' => 'Siti Rahmawati (Admin)',
                'phone' => '081234567891',
                'position' => 'Operational Coordinator',
                'is_active' => true,
                'password' => $password,
            ]
        );

        $picAlpha = User::updateOrCreate(
            ['email' => 'pic.alpha.motif27@gmail.com'],
            [
                'role_id' => $picRole->id,
                'name' => 'Budi Santoso (PIC Alpha)',
                'phone' => '081234567892',
                'position' => 'PIC Team Alpha',
                'is_active' => true,
                'password' => $password,
            ]
        );

        $picBravo = User::updateOrCreate(
            ['email' => 'pic.bravo.motif27@gmail.com'],
            [
                'role_id' => $picRole->id,
                'name' => 'Dimas Wijaya (PIC Bravo)',
                'phone' => '081234567893',
                'position' => 'PIC Team Bravo',
                'is_active' => true,
                'password' => $password,
            ]
        );

        $memberUser = User::updateOrCreate(
            ['email' => 'member.motif27@gmail.com'],
            [
                'role_id' => $memberRole->id,
                'name' => 'Andi Kurniawan (Member)',
                'phone' => '081234567894',
                'position' => 'Sales Executive',
                'is_active' => true,
                'password' => $password,
            ]
        );

        // 4. Teams & Members
        $teamAlpha = Team::updateOrCreate(
            ['code' => 'M27-ALPHA'],
            [
                'name' => 'Team Motif27 Alpha',
                'area' => 'Bandung Raya',
                'pic_user_id' => $picAlpha->id,
                'description' => 'Tim roadshow utama area Bandung Kota, Cimahi, dan Bandung Barat.',
                'is_active' => true,
            ]
        );

        $teamBravo = Team::updateOrCreate(
            ['code' => 'M27-BRAVO'],
            [
                'name' => 'Team Motif27 Bravo',
                'area' => 'Priangan Timur',
                'pic_user_id' => $picBravo->id,
                'description' => 'Tim roadshow area Garut, Tasikmalaya, dan Sumedang.',
                'is_active' => true,
            ]
        );

        $teamDelta = Team::updateOrCreate(
            ['code' => 'M27-DELTA'],
            [
                'name' => 'Team Roadshow Delta',
                'area' => 'Pantura',
                'pic_user_id' => $picAlpha->id,
                'description' => 'Tim roadshow area Subang, Karawang, dan Purwakarta.',
                'is_active' => true,
            ]
        );

        if ($teamAlpha->members()->count() === 0) {
            $teamAlpha->members()->createMany([
                ['user_id' => $picAlpha->id, 'name' => 'Budi Santoso', 'role_in_team' => 'PIC', 'phone' => '081234567892'],
                ['user_id' => $memberUser->id, 'name' => 'Andi Kurniawan', 'role_in_team' => 'Sales', 'phone' => '081234567894'],
                ['name' => 'Dedi Supriyadi', 'role_in_team' => 'Mekanik', 'phone' => '081322110011'],
                ['name' => 'Rizky Maulana', 'role_in_team' => 'Mekanik', 'phone' => '081322110012'],
                ['name' => 'Fajar Nugraha', 'role_in_team' => 'Player', 'phone' => '081322110013'],
                ['name' => 'Nadia Putri', 'role_in_team' => 'Singer', 'phone' => '081322110014'],
            ]);
        }

        if ($teamBravo->members()->count() === 0) {
            $teamBravo->members()->createMany([
                ['user_id' => $picBravo->id, 'name' => 'Dimas Wijaya', 'role_in_team' => 'PIC', 'phone' => '081234567893'],
                ['name' => 'Hendra Gunawan', 'role_in_team' => 'Sales', 'phone' => '081399887701'],
                ['name' => 'Agus Setiawan', 'role_in_team' => 'Mekanik', 'phone' => '081399887702'],
                ['name' => 'Ilham Akbar', 'role_in_team' => 'Player', 'phone' => '081399887703'],
                ['name' => 'Melani Sari', 'role_in_team' => 'Singer', 'phone' => '081399887704'],
            ]);
        }

        if ($teamDelta->members()->count() === 0) {
            $teamDelta->members()->createMany([
                ['name' => 'Taufik Hidayat', 'role_in_team' => 'Sales', 'phone' => '081511223344'],
                ['name' => 'Yusuf Rahman', 'role_in_team' => 'Mekanik', 'phone' => '081511223345'],
            ]);
        }

        // 5. Roadshow Events
        $today = Carbon::today();
        $alphaMembers = $teamAlpha->members()->get();
        $bravoMembers = $teamBravo->members()->get();

        $eventsSeed = [
            [
                'event_code' => 'RDS-202611-001',
                'name' => 'Honda AT Family Day Cimahi',
                'event_date' => $today->copy()->subDays(12)->toDateString(),
                'start_time' => '09:00',
                'end_time' => '17:00',
                'team_id' => $teamAlpha->id,
                'dealer' => 'Daya Motor Cimahi',
                'area' => 'Bandung Raya',
                'location_name' => 'Alun-Alun Kota Cimahi',
                'district' => 'Cimahi Tengah',
                'regency' => 'Kota Cimahi',
                'address' => 'Jl. Jend. H. Amir Machmud No.1, Cimahi',
                'latitude' => -6.8722200,
                'longitude' => 107.5425100,
                'status' => 'completed',
                'notes' => 'Event selesai dengan antusiasme tinggi di akhir pekan.',
                'created_by' => $admin->id,
            ],
            [
                'event_code' => 'RDS-202611-002',
                'name' => 'Honda PCX160 Roadshow Garut',
                'event_date' => $today->copy()->subDays(5)->toDateString(),
                'start_time' => '09:30',
                'end_time' => '17:30',
                'team_id' => $teamBravo->id,
                'dealer' => 'Netral Jaya Motor Garut',
                'area' => 'Priangan Timur',
                'location_name' => 'Lapangan Kerkhof Garut',
                'district' => 'Tarogong Kidul',
                'regency' => 'Kabupaten Garut',
                'address' => 'Jl. Merdeka, Jayaraga, Tarogong Kidul, Garut',
                'latitude' => -7.2073100,
                'longitude' => 107.8965200,
                'status' => 'completed',
                'notes' => 'Service kunjung & test ride berjalan lancar.',
                'created_by' => $admin->id,
            ],
            [
                'event_code' => 'RDS-202612-003',
                'name' => 'Honda Stylo 160 Urban Fest Bandung',
                'event_date' => $today->toDateString(),
                'start_time' => '09:00',
                'end_time' => '18:00',
                'team_id' => $teamAlpha->id,
                'dealer' => 'Bintang Motor Asia Afrika',
                'area' => 'Bandung Raya',
                'location_name' => 'Taman Cikapayang Dago',
                'district' => 'Coblong',
                'regency' => 'Kota Bandung',
                'address' => 'Jl. Ir. H. Juanda No.79, Lebakgede, Coblong, Bandung',
                'latitude' => -6.8981100,
                'longitude' => 107.6126400,
                'status' => 'scheduled',
                'notes' => 'Siap untuk check-in tim lapangan hari ini.',
                'created_by' => $admin->id,
            ],
            [
                'event_code' => 'RDS-202612-004',
                'name' => 'Honda BeAT Street Festival Sumedang',
                'event_date' => $today->copy()->addDays(1)->toDateString(),
                'start_time' => '09:00',
                'end_time' => '17:00',
                'team_id' => $teamBravo->id,
                'dealer' => 'Mitra Jaya Sumedang',
                'area' => 'Priangan Timur',
                'location_name' => 'Alun-Alun Sumedang',
                'district' => 'Sumedang Selatan',
                'regency' => 'Kabupaten Sumedang',
                'address' => 'Jl. Prabu Geusan Ulun, Regol Wetan, Sumedang',
                'latitude' => -6.8584100,
                'longitude' => 107.9206200,
                'status' => 'scheduled',
                'notes' => 'Reminder H-1 aktif.',
                'created_by' => $admin->id,
            ],
            [
                'event_code' => 'RDS-202612-005',
                'name' => 'Honda Vario 160 Campus Tour',
                'event_date' => $today->copy()->addDays(3)->toDateString(),
                'start_time' => null,
                'end_time' => null,
                'team_id' => $teamAlpha->id,
                'dealer' => null,
                'area' => 'Bandung Raya',
                'location_name' => 'Lapangan Gasibu Bandung',
                'district' => 'Bandung Wetan',
                'regency' => 'Kota Bandung',
                'address' => 'Jl. Diponegoro, Citarum, Bandung Wetan',
                'latitude' => null,
                'longitude' => null,
                'status' => 'scheduled',
                'notes' => 'Data dealer, jam acara, GPS, dan personil belum dilengkapi.',
                'created_by' => $admin->id,
            ],
            [
                'event_code' => 'RDS-202612-006',
                'name' => 'Honda CB150X Adventure Subang',
                'event_date' => $today->copy()->addDays(7)->toDateString(),
                'start_time' => '08:30',
                'end_time' => '16:30',
                'team_id' => $teamDelta->id,
                'dealer' => 'Tunas Dwipa Matra Subang',
                'area' => 'Pantura',
                'location_name' => 'Alun-Alun Kabupaten Subang',
                'district' => 'Subang',
                'regency' => 'Kabupaten Subang',
                'address' => 'Jl. Wangsa Goparana, Karanganyar, Subang',
                'latitude' => -6.5715400,
                'longitude' => 107.7587300,
                'status' => 'scheduled',
                'notes' => 'Persiapan H-7.',
                'created_by' => $admin->id,
            ],
        ];

        foreach ($eventsSeed as $idx => $data) {
            $event = RoadshowEvent::updateOrCreate(['event_code' => $data['event_code']], $data);

            // Assign personnel except for incomplete event 005
            if ($event->personnel()->count() === 0 && $event->event_code !== 'RDS-202612-005') {
                $pool = $event->team_id === $teamBravo->id ? $bravoMembers : $alphaMembers;
                foreach ($pool as $m) {
                    $event->personnel()->create([
                        'team_member_id' => $m->id,
                        'user_id' => $m->user_id,
                        'name' => $m->name,
                        'role' => $m->role_in_team,
                        'phone' => $m->phone,
                    ]);
                }
            }

            // Sample Attendance & Motif27 Report for completed events
            if ($event->status === 'completed') {
                $att = Attendance::firstOrCreate(
                    [
                        'roadshow_event_id' => $event->id,
                        'team_id' => $event->team_id,
                    ],
                    [
                        'submitted_by' => $event->team_id === $teamBravo->id ? $picBravo->id : $picAlpha->id,
                        'attendance_date' => $event->event_date,
                        'area' => $event->area,
                        'location_name' => $event->location_name,
                        'district' => $event->district,
                        'personnel_name' => $event->team_id === $teamBravo->id ? 'Dimas Wijaya' : 'Budi Santoso',
                        'check_in_at' => Carbon::parse($event->event_date)->setTime(8, 45),
                        'check_in_lat' => $event->latitude,
                        'check_in_lng' => $event->longitude,
                        'check_in_distance_meters' => 18,
                        'check_out_at' => Carbon::parse($event->event_date)->setTime(17, 15),
                        'check_out_lat' => $event->latitude,
                        'check_out_lng' => $event->longitude,
                        'check_out_distance_meters' => 24,
                        'status' => 'completed',
                        'notes' => 'Absensi lengkap tepat waktu.',
                    ]
                );

                if ($att->members()->count() === 0) {
                    $pool = $event->team_id === $teamBravo->id ? $bravoMembers : $alphaMembers;
                    foreach ($pool as $m) {
                        $att->members()->create([
                            'team_member_id' => $m->id,
                            'name' => $m->name,
                            'role' => $m->role_in_team,
                        ]);
                    }
                }

                ActivityReport::firstOrCreate(
                    ['roadshow_event_id' => $event->id],
                    [
                        'attendance_id' => $att->id,
                        'submitted_by' => $att->submitted_by,
                        'event_name' => $event->name,
                        'report_date' => $event->event_date,
                        'location_name' => $event->location_name,
                        'area' => $event->area,
                        'dealer' => $event->dealer,
                        'district' => $event->district,
                        'regency' => $event->regency,
                        'mechanics_count' => $idx === 0 ? '3' : '2',
                        'visitors_count' => $idx === 0 ? '245' : '180',
                        'motorkux_downloads' => $idx === 0 ? '64' : '42',
                        'service_count' => $idx === 0 ? '28' : '19',
                        'hot_prospect' => $idx === 0 ? '35' : '24',
                        'deal_on_spot' => $idx === 0 ? '11' : '7',
                        'sales_count' => $idx === 0 ? '4' : '3',
                        'qr_scan_count' => $idx === 0 ? '112' : '78',
                        'test_ride_count' => $idx === 0 ? '46' : '31',
                        'display_products' => [
                            ['name' => 'Honda Stylo 160 ABS', 'unit_count' => '2'],
                            ['name' => 'Honda PCX 160 RoadSync', 'unit_count' => '2'],
                            ['name' => 'Honda BeAT Deluxe', 'unit_count' => '1'],
                        ],
                        'player_name' => $idx === 0 ? 'Fajar Nugraha' : 'Ilham Akbar',
                        'player_phone' => $idx === 0 ? '081322110013' : '081399887703',
                        'singer_name' => $idx === 0 ? 'Nadia Putri' : 'Melani Sari',
                        'singer_phone' => $idx === 0 ? '081322110014' : '081399887704',
                        'check_in_time' => '08:45',
                        'check_out_time' => '17:15',
                        'notes' => 'Kegiatan berlangsung kondusif, target hot prospect tercapai.',
                        'status' => 'verified',
                    ]
                );
            }
        }

        // Trigger initial H-7/H-3/H-1/H-0 & incomplete event notifications
        if (AppNotification::count() === 0) {
            app(NotificationService::class)->processEventReminders();
        }

        $this->call(DealerAndLocationBackfillSeeder::class);
    }
}
