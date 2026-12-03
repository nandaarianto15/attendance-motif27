# Honda Roadshow Management System: Motif27

Aplikasi web terintegrasi (**Laravel 13 + React + TypeScript + Tailwind CSS + MySQL + Leaflet OpenStreetMap**) untuk mengelola jadwal roadshow Honda, lokasi peta interaktif, absensi GPS dengan foto timestamp overlay permanen, laporan kegiatan format Motif27, manajemen team, notifikasi otomatis, serta rekapitulasi monitoring (PDF & Excel).

---

## Fitur Utama

1. **Dashboard Operasional**: Statistik roadshow, upcoming & completed events, persentase kelengkapan absensi dan report, visualisasi performa 6 bulan terakhir, kalender interaktif, dan aktivitas terbaru.
2. **Roadshow Scheduling**: CRUD jadwal roadshow lengkap dengan pemilihan koordinat via **Leaflet + OpenStreetMap**, custom nama team, tagging personil (PIC, Sales, Mekanik, Player, Singer), filter tanggal/area/team/status, tampilan List & Kalender, serta pengingat otomatis **H-7, H-3, H-1, Hari H** dan deteksi data event yang belum lengkap.
3. **Absensi Lapangan (Anti-Duplikat & Timestamp Overlay)**:
   - 1 anggota perwakilan per team per event (mencegah absensi ganda).
   - Capture GPS browser & hitung jarak otomatis terhadap koordinat event.
   - Upload/kamera foto dengan **watermark timestamp, lokasi, event, dan GPS permanen** yang diproses di server (PHP GD).
   - Validasi waktu server & deteksi selisih waktu perangkat (*anti-time manipulation*).
4. **Laporan Kegiatan Format Motif27**: Form dinamis yang mendukung input `"-"`, angka, teks, multiple produk display, dokumentasi foto kegiatan, terhubung dengan jadwal & absensi, serta ekspor **PDF** dan **Excel (.xlsx)**.
5. **Manajemen Team**: CRUD team custom, tambah/hapus anggota, assign PIC & role, kontak personil, dan riwayat penugasan.
6. **Notifikasi & WhatsApp Readiness**: In-app notification center + `whatsapp_logs` & layanan gateway siap pakai (`WHATSAPP_ENABLED=true` di `.env`).
7. **Rekap & Monitoring**: Rekap per periode, team, area, dealer, dan event dengan ekspor **PDF** & **Excel**.
8. **RBAC (Role-Based Access Control)**: `Super Admin`, `Admin`, `PIC / Team Leader`, dan `Member` yang diterapkan di backend middleware maupun frontend.

---

## Akun Demo

Semua akun demo menggunakan password: **`password`**

| Role | Email | Hak Akses |
| :--- | :--- | :--- |
| **Super Admin** | `superadmin.motif27@gmail.com` | Full access termasuk manajemen User & RBAC |
| **Admin** | `admin.motif27@gmail.com` | Kelola event, team, anggota, absensi, report, & ekspor |
| **PIC / Team Leader (Alpha)** | `pic.alpha.motif27@gmail.com` | Kelola event Team Alpha & Delta, submit absensi & laporan Motif27 |
| **PIC / Team Leader (Bravo)** | `pic.bravo.motif27@gmail.com` | Kelola event Team Bravo, submit absensi & laporan Motif27 |
| **Member** | `member.motif27@gmail.com` | Melihat jadwal, absensi, dan aktivitas team (read-only) |

---

## Instalasi & Menjalankan Proyek

### Prasyarat
- PHP >= 8.3 (ekstensi `pdo_mysql`, `gd`, `zip`, `fileinfo`, `mbstring`)
- Composer
- Node.js >= 20 & npm
- MySQL / MariaDB

### Langkah Instalasi

```bash
# 1. Install dependensi PHP & Frontend
composer install
npm install

# 2. Salin konfigurasi environment
cp .env.example .env
php artisan key:generate

# 3. Sesuaikan koneksi MySQL di .env
# DB_CONNECTION=mysql
# DB_HOST=127.0.0.1
# DB_PORT=3306
# DB_DATABASE=roadshow_motif27
# DB_USERNAME=root
# DB_PASSWORD=

# 4. Buat storage link untuk akses foto publik
php artisan storage:link

# 5. Jalankan migrasi dan seeder data awal
php artisan migrate --seed

# 6. Build frontend (atau gunakan npm run dev untuk mode development)
npm run build

# 7. Jalankan server Laravel
php artisan serve
```

Untuk menjalankan scheduler reminder H-7/H-3/H-1/H-0 secara otomatis setiap hari:
```bash
php artisan schedule:work
```

---

## Pengujian Otomatis

```bash
php artisan test
```
