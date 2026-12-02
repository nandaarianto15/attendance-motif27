<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <title>Laporan Roadshow - {{ $report->event_name }}</title>
    <style>
        body { font-family: DejaVu Sans, sans-serif; font-size: 11px; color: #18181b; margin: 20px; }
        .header { background: #dc2626; color: #fff; padding: 14px 18px; border-radius: 6px; margin-bottom: 16px; }
        .header h1 { margin: 0; font-size: 16px; letter-spacing: 0.4px; }
        .header p { margin: 4px 0 0; font-size: 10px; opacity: 0.9; }
        .section-title { font-size: 12px; font-weight: bold; color: #dc2626; border-bottom: 1.5px solid #e4e4e7; padding-bottom: 4px; margin: 14px 0 8px; }
        table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
        th, td { border: 1px solid #e4e4e7; padding: 6px 8px; text-align: left; vertical-align: top; }
        th { background: #f4f4f5; font-weight: bold; width: 32%; color: #27272a; }
        .badge { display: inline-block; padding: 2px 8px; border-radius: 4px; font-size: 9px; font-weight: bold; background: #fff7ed; color: #c2410c; border: 1px solid #fdba74; }
        .grid-2 { width: 100%; }
        .photos { margin-top: 10px; }
        .photo-item { display: inline-block; width: 47%; margin: 0 2% 10px 0; vertical-align: top; border: 1px solid #e4e4e7; padding: 4px; }
        .photo-item img { width: 100%; max-height: 180px; object-fit: cover; }
        .photo-caption { font-size: 9px; color: #52525b; margin-top: 3px; }
    </style>
</head>
<body>
    <div class="header">
        <h1>LAPORAN KEGIATAN ROADSHOW HONDA (FORMAT MOTIF27)</h1>
        <p>Kode Event: {{ $report->event?->event_code ?? '-' }} | Status: {{ strtoupper($report->status) }}</p>
    </div>

    <div class="section-title">Informasi Umum Event</div>
    <table>
        <tr><th>Nama / Event Roadshow</th><td>{{ $report->event_name }}</td></tr>
        <tr><th>Tanggal</th><td>{{ $report->report_date?->format('d M Y') ?? '-' }}</td></tr>
        <tr><th>Team</th><td>{{ $report->event?->team_display_name ?? '-' }}</td></tr>
        <tr><th>Area / Dealer</th><td>{{ $report->area }} / {{ $report->dealer ?? '-' }}</td></tr>
        <tr><th>Lokasi</th><td>{{ $report->location_name }}</td></tr>
        <tr><th>Kecamatan / Kabupaten</th><td>{{ $report->district ?? '-' }} / {{ $report->regency ?? '-' }}</td></tr>
        <tr><th>Check-In / Check-Out</th><td>{{ $report->check_in_time ?? '-' }} s/d {{ $report->check_out_time ?? '-' }}</td></tr>
    </table>

    <div class="section-title">Capaian & Aktivitas Lapangan</div>
    <table>
        <tr><th>Jumlah Mekanik Hadir</th><td>{{ $report->mechanics_count }}</td></tr>
        <tr><th>Jumlah Sales Hadir</th><td>{{ $report->sales_count }}</td></tr>
        <tr><th>Jumlah Pengunjung</th><td>{{ $report->visitors_count }}</td></tr>
        <tr><th>Download MotorkuX</th><td>{{ $report->motorkux_downloads }}</td></tr>
        <tr><th>Jumlah Service</th><td>{{ $report->service_count }}</td></tr>
        <tr><th>Hot Prospect</th><td>{{ $report->hot_prospect }}</td></tr>
        <tr><th>Deal On The Spot</th><td>{{ $report->deal_on_spot }}</td></tr>
        <tr><th>Jumlah Scan QR</th><td>{{ $report->qr_scan_count }}</td></tr>
        <tr><th>Test Ride</th><td>{{ $report->test_ride_count }}</td></tr>
    </table>

    <div class="section-title">Produk Display & Hiburan</div>
    <table>
        <tr>
            <th>Produk Display</th>
            <td>
                @if(!empty($report->display_products))
                    @foreach($report->display_products as $prod)
                        <span class="badge">{{ is_array($prod) ? ($prod['name'] ?? '-') : $prod }}@if(is_array($prod) && !empty($prod['unit_count'])) ({{ $prod['unit_count'] }} unit)@endif</span>
                    @endforeach
                @else
                    -
                @endif
            </td>
        </tr>
        <tr><th>Player & Kontak</th><td>{{ $report->player_name ?? '-' }} {{ $report->player_phone ? "({$report->player_phone})" : '' }}</td></tr>
        <tr><th>Singer & Kontak</th><td>{{ $report->singer_name ?? '-' }} {{ $report->singer_phone ? "({$report->singer_phone})" : '' }}</td></tr>
        <tr><th>Catatan Tambahan</th><td>{{ $report->notes ?? '-' }}</td></tr>
    </table>

    @if($report->photos->count() > 0)
        <div class="section-title">Dokumentasi Foto Kegiatan</div>
        <div class="photos">
            @foreach($report->photos as $photo)
                @php $absPath = storage_path('app/public/' . $photo->photo_path); @endphp
                @if(file_exists($absPath))
                    <div class="photo-item">
                        <img src="{{ $absPath }}" alt="Foto Kegiatan">
                        <div class="photo-caption">{{ $photo->caption ?? 'Dokumentasi Kegiatan' }}</div>
                    </div>
                @endif
            @endforeach
        </div>
    @endif
</body>
</html>
