<?php

namespace App\Services;

use App\Models\ActivityReport;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Support\Collection;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use PhpOffice\PhpSpreadsheet\Style\Border;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ExportService
{
    public function exportActivityReportPdf(ActivityReport $report)
    {
        $report->load(['event.team', 'attendance.members', 'photos', 'submitter']);
        $pdf = Pdf::loadView('exports.activity_report_pdf', compact('report'))
            ->setPaper('a4', 'portrait');

        $filename = 'laporan-roadshow-' . ($report->event?->event_code ?? $report->id) . '.pdf';

        return $pdf->download($filename);
    }

    public function exportActivityReportExcel(ActivityReport $report): StreamedResponse
    {
        $report->load(['event.team', 'attendance.members']);

        $spreadsheet = new Spreadsheet();
        $sheet = $spreadsheet->getActiveSheet();
        $sheet->setTitle('Laporan Motif27');

        $sheet->setCellValue('A1', 'LAPORAN KEGIATAN ROADSHOW HONDA (FORMAT MOTIF27)');
        $sheet->mergeCells('A1:C1');
        $sheet->getStyle('A1')->getFont()->setBold(true)->setSize(13)->getColor()->setARGB('FFFFFFFF');
        $sheet->getStyle('A1:C1')->getFill()->setFillType(Fill::FILL_SOLID)->getStartColor()->setARGB('FFDC2626');
        $sheet->getRowDimension(1)->setRowHeight(28);

        $productsText = collect($report->display_products ?? [])->map(function ($p) {
            $name = is_array($p) ? ($p['name'] ?? '-') : $p;
            $qty = is_array($p) && !empty($p['unit_count']) ? " ({$p['unit_count']} unit)" : '';
            return $name . $qty;
        })->implode(', ') ?: '-';

        $rows = [
            ['Kode Event', $report->event?->event_code ?? '-'],
            ['Nama / Event Roadshow', $report->event_name],
            ['Tanggal', $report->report_date?->format('d M Y') ?? '-'],
            ['Team', $report->event?->team_display_name ?? '-'],
            ['Area', $report->area],
            ['Dealer', $report->dealer ?? '-'],
            ['Lokasi', $report->location_name],
            ['Kecamatan', $report->district ?? '-'],
            ['Kabupaten', $report->regency ?? '-'],
            ['Jumlah Mekanik Hadir', $report->mechanics_count],
            ['Jumlah Pengunjung', $report->visitors_count],
            ['Download MotorkuX', $report->motorkux_downloads],
            ['Jumlah Service', $report->service_count],
            ['Hot Prospect', $report->hot_prospect],
            ['Deal On The Spot', $report->deal_on_spot],
            ['Jumlah Sales Hadir', $report->sales_count],
            ['Jumlah Scan QR', $report->qr_scan_count],
            ['Test Ride', $report->test_ride_count],
            ['Produk Display', $productsText],
            ['Player & Kontak', trim(($report->player_name ?? '-') . ' ' . ($report->player_phone ? "({$report->player_phone})" : ''))],
            ['Singer & Kontak', trim(($report->singer_name ?? '-') . ' ' . ($report->singer_phone ? "({$report->singer_phone})" : ''))],
            ['Check-In', $report->check_in_time ?? '-'],
            ['Check-Out', $report->check_out_time ?? '-'],
            ['Catatan', $report->notes ?? '-'],
            ['Status Laporan', strtoupper($report->status)],
        ];

        $rowIndex = 3;
        foreach ($rows as [$label, $value]) {
            $sheet->setCellValue("A{$rowIndex}", $label);
            $sheet->setCellValue("B{$rowIndex}", $value);
            $sheet->mergeCells("B{$rowIndex}:C{$rowIndex}");
            $sheet->getStyle("A{$rowIndex}")->getFont()->setBold(true);
            $sheet->getStyle("A{$rowIndex}:C{$rowIndex}")->getBorders()->getAllBorders()->setBorderStyle(Border::BORDER_THIN);
            $rowIndex++;
        }

        $sheet->getColumnDimension('A')->setWidth(30);
        $sheet->getColumnDimension('B')->setWidth(35);
        $sheet->getColumnDimension('C')->setWidth(25);

        $filename = 'laporan-roadshow-' . ($report->event?->event_code ?? $report->id) . '.xlsx';

        return response()->streamDownload(function () use ($spreadsheet) {
            $writer = new Xlsx($spreadsheet);
            $writer->save('php://output');
        }, $filename, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ]);
    }

    public function exportRecapPdf(Collection $events, array $filters = [])
    {
        $pdf = Pdf::loadView('exports.recap_pdf', [
            'events' => $events,
            'filters' => $filters,
            'generatedAt' => now()->format('d M Y H:i'),
        ])->setPaper('a4', 'landscape');

        return $pdf->download('rekap-roadshow-' . now()->format('Ymd-His') . '.pdf');
    }

    public function exportRecapExcel(Collection $events): StreamedResponse
    {
        $spreadsheet = new Spreadsheet();
        $sheet = $spreadsheet->getActiveSheet();
        $sheet->setTitle('Rekap Roadshow');

        $headers = [
            'Kode Event', 'Tanggal', 'Nama Event', 'Team', 'Area', 'Dealer',
            'Lokasi', 'Kecamatan', 'Kabupaten', 'Status Event', 'Absensi',
            'Hadir/Ditugaskan', 'Check-In', 'Check-Out',
            'Status Report', 'Pengunjung', 'MotorkuX', 'Service', 'Hot Prospect', 'Deal On Spot', 'Test Ride'
        ];

        $col = 'A';
        foreach ($headers as $header) {
            $sheet->setCellValue("{$col}1", $header);
            $sheet->getColumnDimension($col)->setAutoSize(true);
            $col++;
        }

        $sheet->getStyle('A1:U1')->getFont()->setBold(true)->getColor()->setARGB('FFFFFFFF');
        $sheet->getStyle('A1:U1')->getFill()->setFillType(Fill::FILL_SOLID)->getStartColor()->setARGB('FFDC2626');
        $sheet->getStyle('A1:U1')->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);

        $row = 2;
        foreach ($events as $event) {
            $att = $event->attendances->first();
            $rep = $event->activityReport;
            $assignedCount = $event->personnel->count() ?: ($event->team?->members->count() ?? 0);
            $presentCount = $att ? $att->members->count() : 0;

            $sheet->setCellValue("A{$row}", $event->event_code);
            $sheet->setCellValue("B{$row}", $event->event_date?->format('Y-m-d'));
            $sheet->setCellValue("C{$row}", $event->name);
            $sheet->setCellValue("D{$row}", $event->team_display_name);
            $sheet->setCellValue("E{$row}", $event->area);
            $sheet->setCellValue("F{$row}", $event->dealerRecord?->name ?? $event->dealer ?? '-');
            $sheet->setCellValue("G{$row}", $event->location_name);
            $sheet->setCellValue("H{$row}", $event->district ?? '-');
            $sheet->setCellValue("I{$row}", $event->regency ?? '-');
            $sheet->setCellValue("J{$row}", strtoupper($event->status));
            $sheet->setCellValue("K{$row}", $att ? strtoupper($att->status) : 'BELUM ABSEN');
            $sheet->setCellValue("L{$row}", "{$presentCount}/{$assignedCount}");
            $sheet->setCellValue("M{$row}", $att?->check_in_at?->format('H:i') ?? '-');
            $sheet->setCellValue("N{$row}", $att?->check_out_at?->format('H:i') ?? '-');
            $sheet->setCellValue("O{$row}", $rep ? strtoupper($rep->status) : 'BELUM LAPOR');
            $sheet->setCellValue("P{$row}", $rep?->visitors_count ?? '-');
            $sheet->setCellValue("Q{$row}", $rep?->motorkux_downloads ?? '-');
            $sheet->setCellValue("R{$row}", $rep?->service_count ?? '-');
            $sheet->setCellValue("S{$row}", $rep?->hot_prospect ?? '-');
            $sheet->setCellValue("T{$row}", $rep?->deal_on_spot ?? '-');
            $sheet->setCellValue("U{$row}", $rep?->test_ride_count ?? '-');
            $row++;
        }

        $filename = 'rekap-roadshow-' . now()->format('Ymd-His') . '.xlsx';

        return response()->streamDownload(function () use ($spreadsheet) {
            $writer = new Xlsx($spreadsheet);
            $writer->save('php://output');
        }, $filename, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ]);
    }
}
