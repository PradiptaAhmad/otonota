import { ChartColumn, ChartSpline } from 'lucide-react';
import { useState } from 'react';
const compact = new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 });

interface Props {
  series: { label: string; revenue: number; count: number }[];
  currency: (value: number) => string;
  children: React.ReactNode;
}

export function SalesChart({ series, currency, children }: Props) {
  const [bars, setBars] = useState(false);
  const [idx, pick] = useState(6);
  const [metric, choose] = useState<'revenue' | 'count'>('revenue');
  const data = series.map((day) => day[metric]);
  const peak = Math.max(4, ...data);
  const step = 10 ** Math.max(0, Math.floor(Math.log10(peak)) - 1);
  const max = Math.ceil(peak / (4 * step)) * 4 * step;
  const pts = data.map((d, j) => [j * 88, 156 - (140 * d) / max]),
    path =
      'M' +
      pts
        .map(([x, y], j) =>
          j
            ? 'C' + (x - 44) + ' ' + pts[j - 1][1] + ' ' + (x - 44) + ' ' + y + ' ' + x + ' ' + y
            : x + ' ' + y,
        )
        .join(' ');
  return (
    <section className="card graph">
      <div className="row spread wrap">
        <h2>Tren penjualan</h2>
        <div className="chart-controls">
          <select
            aria-label="Jenis grafik"
            className="smselect"
            value={metric}
            onChange={(e) => choose(e.target.value === 'count' ? 'count' : 'revenue')}
          >
            <option value="revenue">Omzet</option>
            <option value="count">Transaksi</option>
          </select>
          <button aria-label="Grafik garis" aria-pressed={!bars} onClick={() => setBars(false)}>
            <ChartSpline />
          </button>
          <button aria-label="Grafik batang" aria-pressed={bars} onClick={() => setBars(true)}>
            <ChartColumn />
          </button>
        </div>
      </div>
      <div className="row spread my-3">
        <span className="row">
          <i />7 hari terakhir
        </span>
        <b className="readout">
          {series[idx].label} • {metric === 'count' ? data[idx] + ' transaksi' : currency(data[idx])}
        </b>
      </div>
      <div className={bars ? 'chart bar-view' : 'chart'}>
        <div className="axis">
          {[4, 3, 2, 1, 0].map((i) => (
            <small key={i}>{compact.format((i * max) / 4)}</small>
          ))}
        </div>
        <div className="plot">
          <svg
            viewBox="0 0 528 162"
            preserveAspectRatio="none"
            onPointerMove={(e) => {
              let r = e.currentTarget.getBoundingClientRect();
              pick(Math.min(6, Math.max(0, Math.round((6 * (e.clientX - r.left)) / r.width))));
            }}
          >
            <defs>
              <pattern
                id="hatch"
                width="7"
                height="7"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(35)"
              >
                <rect width="7" height="7" fill="#cfeaae" />
                <rect width="2" height="7" fill="#f3f6f3" />
              </pattern>
              <linearGradient id="light" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#9bbc86" stopOpacity=".54" />
                <stop offset="100%" stopColor="#c7dfbc" stopOpacity=".08" />
              </linearGradient>
            </defs>
            {[0, 1, 2, 3, 4].map((i) => (
              <path key={i} d={'M0 ' + (16 + i * 35) + 'h528'} stroke="#dae5db" strokeDasharray="4 5" />
            ))}
            {bars ? (
              <g key={'bar' + metric}>
                {pts.map(([x, y], j) => (
                  <rect
                    className="column"
                    key={j}
                    x={x - 17}
                    y={y}
                    width="34"
                    height={Math.max(0, 156 - y)}
                    rx="6"
                    fill={j === idx ? '#1b5844' : 'url(#hatch)'}
                  />
                ))}
              </g>
            ) : (
              <g key={metric} className="trend">
                <path d={path + ' V156 H0Z'} fill="url(#light)" />
                <path
                  d={path}
                  className="curve"
                  fill="none"
                  stroke="#136047"
                  strokeWidth="3.5"
                  vectorEffect="non-scaling-stroke"
                />
                <path d={'M' + pts[idx].join(' ') + ' V156'} stroke="#508467" strokeDasharray="5 3" />
                <circle
                  cx={pts[idx][0]}
                  cy={pts[idx][1]}
                  r="5.5"
                  fill="#1b5844"
                  stroke="white"
                  strokeWidth="2"
                />
              </g>
            )}
          </svg>
          <div className="ticks">
            {pts.map((_, j) => (
              <button
                className={j === idx ? 'picked' : ''}
                key={j}
                aria-pressed={j === idx}
                onFocus={() => pick(j)}
                onClick={() => pick(j)}
                aria-label={
                  series[j].label +
                  ', ' +
                  (metric === 'count' ? data[j] + ' transaksi' : currency(data[j]))
                }
              >
                {series[j].label}
              </button>
            ))}
          </div>
        </div>
      </div>
      {children}
    </section>
  );
}
