import { useState } from 'react';

interface BandPoint {
  index: number;
  date: string;
  overall: number;
  fluency: number;
  lexical: number;
  grammar: number;
  pronunciation: number;
}

export function BandProgressionChart({ data }: { data: BandPoint[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (data.length === 0) {
    return (
      <div className="h-56 flex flex-col items-center justify-center text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
          No completed test scores yet
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs">
          Complete your first speaking mock test to chart your overall band trajectory across sessions.
        </p>
      </div>
    );
  }

  const width = 560;
  const height = 210;
  const padLeft = 34;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 32;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const minBand = 4.0;
  const maxBand = 9.0;

  const getX = (i: number) =>
    data.length === 1
      ? padLeft + chartW / 2
      : padLeft + (i / (data.length - 1)) * chartW;
  const getY = (band: number) =>
    padTop + ((maxBand - band) / (maxBand - minBand)) * chartH;

  const points = data.map((d, i) => ({ x: getX(i), y: getY(d.overall), d }));
  const polylinePts = points.map((p) => `${p.x},${p.y}`).join(' ');
  const areaPts =
    points.length > 1
      ? `${points[0].x},${padTop + chartH} ${polylinePts} ${points[points.length - 1].x},${padTop + chartH}`
      : '';

  const active = hoveredIdx !== null ? points[hoveredIdx] : points[points.length - 1];

  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-3 text-xs text-slate-500 dark:text-slate-400">
        <span>
          Session #{active.d.index} · {new Date(active.d.date).toLocaleDateString()}
        </span>
        <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
          Estimated Band {active.d.overall.toFixed(1)}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-52 overflow-visible"
        role="img"
        aria-label="IELTS Speaking Band progression chart"
      >
        <defs>
          <linearGradient id="bandAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4338ca" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#4338ca" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {[4, 5, 6, 7, 8, 9].map((bandVal) => {
          const y = getY(bandVal);
          return (
            <g key={bandVal}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                className="stroke-slate-200 dark:stroke-slate-800"
                strokeDasharray="3 3"
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono-tabular"
              >
                {bandVal}
              </text>
            </g>
          );
        })}

        {areaPts && <polygon points={areaPts} fill="url(#bandAreaGrad)" />}

        {points.length > 1 && (
          <polyline
            fill="none"
            stroke="#4338ca"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={polylinePts}
          />
        )}

        {points.map((p, idx) => {
          const isHovered = hoveredIdx === idx;
          return (
            <g key={p.d.index}>
              <circle
                cx={p.x}
                cy={p.y}
                r={isHovered ? 6 : 4.5}
                className="fill-white dark:fill-slate-950 stroke-indigo-700 dark:stroke-indigo-400 cursor-pointer transition-all"
                strokeWidth={isHovered ? 3 : 2.5}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              />
              <text
                x={p.x}
                y={height - 10}
                textAnchor="middle"
                className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono-tabular"
              >
                T{p.d.index}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function CriteriaBreakdownBars({
  fluency,
  lexical,
  grammar,
  pronunciation,
}: {
  fluency: number;
  lexical: number;
  grammar: number;
  pronunciation: number;
}) {
  const rows = [
    { label: 'Fluency & Coherence', score: fluency },
    { label: 'Lexical Resource', score: lexical },
    { label: 'Grammatical Range & Accuracy', score: grammar },
    { label: 'Pronunciation', score: pronunciation },
  ];

  return (
    <div className="space-y-4">
      {rows.map((row) => {
        const pct = Math.min(100, Math.max(0, (row.score / 9) * 100));
        return (
          <div key={row.label} className="space-y-1.5">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-slate-700 dark:text-slate-200">{row.label}</span>
              <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
                {row.score.toFixed(1)} / 9.0
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-indigo-700 dark:bg-indigo-500 transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
