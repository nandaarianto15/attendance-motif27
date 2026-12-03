import React, { useState } from 'react';
import { BarChart2 } from 'lucide-react';

export interface PerformancePoint {
  period: string;
  full_period: string;
  month: string;
  visitors: number;
  motorkux: number;
  service: number;
  hot_prospect: number;
  deals: number;
  sales: number;
  qr_scans: number;
  test_rides: number;
}

export type MetricKey =
  | 'visitors'
  | 'motorkux'
  | 'service'
  | 'hot_prospect'
  | 'deals'
  | 'sales'
  | 'qr_scans'
  | 'test_rides';

export interface MetricDefinition {
  key: MetricKey;
  label: string;
  color: string;
  description: string;
}

interface MultiLinePerformanceChartProps {
  data: PerformancePoint[];
  activeMetrics: MetricDefinition[];
  hasReportData: boolean;
}

export const MultiLinePerformanceChart: React.FC<MultiLinePerformanceChartProps> = ({
  data,
  activeMetrics,
  hasReportData,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [hoveredMetric, setHoveredMetric] = useState<MetricKey | null>(null);

  if (!hasReportData || data.length === 0) {
    return (
      <div className="h-64 rounded-xl border border-dashed border-zinc-200 bg-zinc-50/70 flex flex-col items-center justify-center text-center px-4">
        <BarChart2 className="h-7 w-7 text-zinc-300 mb-2" />
        <p className="text-xs font-semibold text-zinc-700">Belum ada data performa pada periode ini</p>
        <p className="text-[11px] text-zinc-400 mt-0.5">
          Data grafik akan muncul otomatis setelah laporan Motif27 tercatat pada periode terpilih.
        </p>
      </div>
    );
  }

  if (activeMetrics.length === 0) {
    return (
      <div className="h-64 rounded-xl border border-dashed border-zinc-200 bg-zinc-50/70 flex items-center justify-center px-4 text-center text-xs text-zinc-500">
        Pilih minimal satu metrik untuk menampilkan grafik.
      </div>
    );
  }

  const allActiveValues = data.flatMap((d) => activeMetrics.map((m) => d[m.key] ?? 0));
  const maxVal = Math.max(...allActiveValues, 4);

  const chartW = 640;
  const chartH = 230;
  const padL = 40;
  const padR = 18;
  const padT = 16;
  const padB = 28;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const getX = (idx: number) =>
    data.length > 1 ? padL + (idx * plotW) / (data.length - 1) : padL + plotW / 2;

  const getY = (val: number) => padT + plotH - (val / maxVal) * plotH;

  const labelStep = data.length > 10 ? Math.ceil(data.length / 7) : 1;
  const hoveredPoint = hoveredIdx !== null ? data[hoveredIdx] : null;
  const colWidth = data.length > 1 ? plotW / (data.length - 1) : plotW;

  return (
    <div className="relative">
      <div className="relative w-full overflow-x-auto">
        <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full min-w-[460px] h-60 overflow-visible">
          {/* Y-Axis grid lines & ticks */}
          {[0, 0.25, 0.5, 0.75, 1].map((t, idx) => {
            const y = padT + plotH - t * plotH;
            const tickVal = Math.round(t * maxVal);
            return (
              <g key={idx}>
                <line x1={padL} y1={y} x2={chartW - padR} y2={y} stroke="#f4f4f5" strokeWidth="1" />
                <text x={padL - 8} y={y + 3} textAnchor="end" fontSize="10" fill="#a1a1aa">
                  {tickVal}
                </text>
              </g>
            );
          })}

          {/* Vertical hover guide line */}
          {hoveredIdx !== null && (
            <line
              x1={getX(hoveredIdx)}
              y1={padT}
              x2={getX(hoveredIdx)}
              y2={padT + plotH}
              stroke="#d4d4d8"
              strokeWidth="1.2"
              strokeDasharray="3 3"
            />
          )}

          {/* Lines for each active metric */}
          {activeMetrics.map((metric) => {
            const isDimmed = hoveredMetric !== null && hoveredMetric !== metric.key;
            const pathD = data
              .map((d, i) => `${i === 0 ? 'M' : 'L'} ${getX(i)} ${getY(d[metric.key] ?? 0)}`)
              .join(' ');

            return (
              <g key={metric.key} style={{ opacity: isDimmed ? 0.28 : 1, transition: 'opacity 150ms' }}>
                <path
                  d={pathD}
                  fill="none"
                  stroke={metric.color}
                  strokeWidth={hoveredMetric === metric.key ? 3 : 2.2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {data.map((d, i) => {
                  const val = d[metric.key] ?? 0;
                  const isActive = hoveredIdx === i;
                  return (
                    <circle
                      key={`${metric.key}-${i}`}
                      cx={getX(i)}
                      cy={getY(val)}
                      r={isActive ? 4.8 : 3}
                      fill="#ffffff"
                      stroke={metric.color}
                      strokeWidth={isActive ? 2.5 : 2}
                    />
                  );
                })}
              </g>
            );
          })}

          {/* X-Axis labels */}
          {data.map((d, i) => {
            const showLabel = i % labelStep === 0 || i === data.length - 1;
            if (!showLabel) return null;
            return (
              <text
                key={`x-${i}`}
                x={getX(i)}
                y={chartH - 6}
                textAnchor="middle"
                fontSize="10"
                fontWeight={hoveredIdx === i ? '700' : '500'}
                fill={hoveredIdx === i ? '#18181b' : '#71717a'}
              >
                {d.period}
              </text>
            );
          })}

          {/* Column hover/tap hit zones + individual point hover */}
          {data.map((_, i) => (
            <rect
              key={`hit-${i}`}
              x={getX(i) - colWidth / 2}
              y={padT}
              width={colWidth}
              height={plotH}
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => {
                setHoveredIdx(i);
                setHoveredMetric(null);
              }}
              onMouseLeave={() => {
                setHoveredIdx(null);
                setHoveredMetric(null);
              }}
              onClick={() => setHoveredIdx(hoveredIdx === i ? null : i)}
            />
          ))}

          {activeMetrics.map((metric) =>
            data.map((d, i) => (
              <circle
                key={`pt-hit-${metric.key}-${i}`}
                cx={getX(i)}
                cy={getY(d[metric.key] ?? 0)}
                r={8}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => {
                  setHoveredIdx(i);
                  setHoveredMetric(metric.key);
                }}
                onMouseLeave={() => {
                  setHoveredMetric(null);
                }}
              />
            ))
          )}
        </svg>
        {hoveredPoint && (
          <div className="pointer-events-none absolute right-3 top-3 z-10 max-w-[calc(100%-1.5rem)] rounded-xl border border-zinc-200 bg-white/95 px-3.5 py-2.5 text-[11px] text-zinc-800 shadow-lg backdrop-blur-sm">
            <div className="mb-1.5 flex items-center justify-between gap-4 border-b border-zinc-100 pb-1">
              <span className="font-bold text-zinc-900">
                {hoveredPoint.full_period || hoveredPoint.period}
              </span>
              <span className="text-[10px] text-zinc-500">Detail metrik</span>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4">
              {activeMetrics.map((metric) => (
                <div
                  key={metric.key}
                  className={`flex items-center justify-between gap-2 rounded px-1.5 py-0.5 ${
                    hoveredMetric === metric.key ? 'bg-zinc-100' : ''
                  }`}
                >
                  <span className="inline-flex min-w-0 items-center gap-1.5 text-zinc-600">
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: metric.color }} />
                    <span className="truncate">{metric.label}</span>
                  </span>
                  <span className="shrink-0 font-bold text-zinc-900">
                    {(hoveredPoint[metric.key] ?? 0).toLocaleString('id-ID')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
