<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <title>Rekapitulasi Roadshow Honda</title>
    <style>
        body { font-family: DejaVu Sans, sans-serif; font-size: 9.5px; color: #18181b; margin: 16px; }
        .header { background: #18181b; color: #fff; padding: 12px 16px; border-left: 6px solid #dc2626; margin-bottom: 12px; }
        .header h1 { margin: 0; font-size: 15px; }
        .header p { margin: 3px 0 0; font-size: 9px; color: #d4d4d8; }
        table { width: 100%; border-collapse: collapse; }
        th, td { border: 1px solid #d4d4d8; padding: 5px 6px; text-align: left; }
        th { background: #dc2626; color: #fff; font-size: 9px; }
        tr:nth-child(even) { background: #fafafa; }
    </style>
</head>
<body>
    <div class="header">
        <h1>REKAPITULASI & MONITORING ROADSHOW HONDA</h1>
        <p>Dicetak pada: {{ $generatedAt }} | Total Event: {{ $events->count() }}</p>
    </div>

    <table>
        <thead>
            <tr>
                <th>Kode</th>
                <th>Tanggal</th>
                <th>Event</th>
                <th>Team</th>
                <th>Area / Dealer</th>
                <th>Lokasi</th>
                <th>Status</th>
                <th>Absensi</th>
                <th>Report</th>
                <th>Pengunjung</th>
                <th>Hot Prospect</th>
                <th>Deal</th>
            </tr>
        </thead>
        <tbody>
            @foreach($events as $event)
                @php
                    $att = $event->attendances->first();
                    $rep = $event->activityReport;
                @endphp
                <tr>
                    <td>{{ $event->event_code }}</td>
                    <td>{{ $event->event_date?->format('d/m/Y') }}</td>
                    <td>{{ $event->name }}</td>
                    <td>{{ $event->team_display_name }}</td>
                    <td>{{ $event->area }}<br><small>{{ $event->dealer ?? '-' }}</small></td>
                    <td>{{ $event->location_name }}</td>
                    <td>{{ strtoupper($event->status) }}</td>
                    <td>{{ $att ? strtoupper($att->status) : 'BELUM' }}</td>
                    <td>{{ $rep ? strtoupper($rep->status) : 'BELUM' }}</td>
                    <td>{{ $rep?->visitors_count ?? '-' }}</td>
                    <td>{{ $rep?->hot_prospect ?? '-' }}</td>
                    <td>{{ $rep?->deal_on_spot ?? '-' }}</td>
                </tr>
            @endforeach
        </tbody>
    </table>
</body>
</html>
